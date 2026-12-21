"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { autopilotApi } from "@/api/autopilotApi";
import { BatchClinic, BatchInfo, BatchMeta, QueueFilter, getOldestBatchId } from "./outreachHubHelpers";

interface UseOutreachHubBatchesParams {
  activeHustleId: number;
  isOutreachRunning: boolean;
  notify: (msg: string, type?: "ok" | "err") => void;
}

export function useOutreachHubBatches({
  activeHustleId,
  isOutreachRunning,
  notify,
}: UseOutreachHubBatchesParams) {
  // Batch state
  const [batchMeta, setBatchMeta] = useState<BatchMeta | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [rebalancing, setRebalancing] = useState<boolean>(false);

  // Clinics for the currently selected batch
  const [batchClinics, setBatchClinics] = useState<BatchClinic[]>([]);

  // Unified Terminal & Outreach Channel Tab
  const [channelTab, setChannelTab] = useState<"whatsapp" | "email" | "instagram">("whatsapp");

  // Outreach / Follow-Up Switcher Mode (3.4)
  const [hubMode, setHubMode] = useState<"outreach" | "followup">("outreach");

  // Dispatch workspace state
  const [selectedClinicId, setSelectedClinicId] = useState<number | null>(null);
  const [queueSearch, setQueueSearch] = useState<string>("");
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");

  const [editPhone, setEditPhone] = useState<string>("");
  const [editWaMsg1, setEditWaMsg1] = useState<string>("");
  const [editWaMsg2, setEditWaMsg2] = useState<string>("");
  const [savingDeck, setSavingDeck] = useState<boolean>(false);
  const [togglingSent, setTogglingSent] = useState<boolean>(false);

  const latestBatchReqRef = useRef<number>(0);

  const fetchBatchMeta = useCallback(async () => {
    setBatchLoading(true);
    try {
      const res = await apiFetch<BatchMeta & { clinics: BatchClinic[] }>(
        `/api/batch?hustle_id=${activeHustleId}`
      );
      const meta: BatchMeta = {
        batch_size: res.batch_size,
        batches: res.batches,
        active_batch_id: res.active_batch_id,
      };
      setBatchMeta(meta);

      const oldestId = getOldestBatchId(meta.batches);

      setSelectedBatchId((prev) => {
        if (prev && meta.batches.some((b) => b.batch_id === prev)) return prev;
        return meta.active_batch_id || oldestId;
      });
    } catch {
      // Non-fatal
    } finally {
      setBatchLoading(false);
    }
  }, [activeHustleId]);

  const fetchBatchClinics = useCallback(async (batchId: string) => {
    const reqId = ++latestBatchReqRef.current;
    setBatchLoading(true);
    try {
      const res = await apiFetch<BatchMeta & { clinics: BatchClinic[] }>(
        `/api/batch?hustle_id=${activeHustleId}&batch_id=${encodeURIComponent(batchId)}`
      );
      if (reqId !== latestBatchReqRef.current) return;
      setBatchClinics(Array.isArray(res.clinics) ? res.clinics : []);
      setBatchMeta({
        batch_size: res.batch_size,
        batches: res.batches,
        active_batch_id: res.active_batch_id,
      });
    } catch {
      // Non-fatal - keep previous clinics
    } finally {
      if (reqId === latestBatchReqRef.current) {
        setBatchLoading(false);
      }
    }
  }, [activeHustleId]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchBatchMeta());
  }, [fetchBatchMeta]);

  // Whenever selected batch changes, load its clinics
  useEffect(() => {
    if (selectedBatchId) {
      void Promise.resolve().then(() => fetchBatchClinics(selectedBatchId));
    }
  }, [selectedBatchId, fetchBatchClinics]);

  // Refresh batch meta after outreach finishes
  useEffect(() => {
    if (!isOutreachRunning) {
      if (selectedBatchId) {
        void Promise.resolve().then(() => fetchBatchClinics(selectedBatchId));
      } else {
        void Promise.resolve().then(() => fetchBatchMeta());
      }
    }
  }, [isOutreachRunning, selectedBatchId, fetchBatchClinics, fetchBatchMeta]);

  const handleRebalance = async () => {
    setRebalancing(true);
    try {
      await autopilotApi.rebalanceBatches(activeHustleId, true);
      notify("Leads re-batched successfully!");
      await fetchBatchMeta();
      if (selectedBatchId) {
        await fetchBatchClinics(selectedBatchId);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Re-batch failed", "err");
    } finally {
      setRebalancing(false);
    }
  };

  // Batches filtered according to hub mode (Outreach vs Follow-Up)
  // Invariants:
  // 1. Remove all-lost batches completely from Outreach and Cockpit dropdowns.
  // 2. In Outreach mode: show ONLY batches that have Demo Ready leads (demo_ready_count > 0 or has package_ready/video),
  //    and exclude batches that are entirely unbuilt discovered leads (discovered === total).
  // 3. In Follow-Up mode: show ONLY batches that have a follow-up due today, upcoming, or overdue — and clearly label each as Upcoming or Overdue.
  const displayedBatchOptions = useMemo(() => {
    const allBatches = batchMeta?.batches || [];
    const nonLostBatches = allBatches.filter((b) => {
      if (b.batch_id.startsWith("LOST-BATCH-")) return false;
      if (b.is_all_lost) return false;
      if (b.total > 0 && b.lost_count === b.total) return false;
      const stageLost = (b.stage_counts?.lost ?? 0) + (b.stage_counts?.closed_lost ?? 0);
      if (b.total > 0 && stageLost === b.total) return false;
      return true;
    });

    if (hubMode === "outreach") {
      // Outreach dropdown = Demo Ready only (not unbuilt discovered leads)
      // Must have demo-ready leads (demo_ready_count > 0 or package_ready > 0) AND not be 100% discovered leads.
      const demoReadyBatches = nonLostBatches.filter((b) => {
        if (b.total <= 0) return false;
        const discoveredCount = b.stage_counts?.discovered ?? 0;
        const pkgReadyCount = b.stage_counts?.package_ready ?? 0;
        const queuedCount = b.stage_counts?.queued ?? 0;
        const sentCount = b.sent ?? 0;
        const demoReady = typeof b.demo_ready_count === "number" ? b.demo_ready_count : (pkgReadyCount + queuedCount + sentCount);

        // Exclude batches that have zero demo ready leads or are 100% discovered
        if (demoReady <= 0) return false;
        if (discoveredCount >= b.total) return false;

        // Non-lost batches that have NOT been outreached for the first time yet (or have unsent ready leads)
        return b.sent === 0 || b.ready_unsent > 0;
      });

      return demoReadyBatches.map((b) => {
        const demoCount = typeof b.demo_ready_count === "number" ? b.demo_ready_count : (b.stage_counts?.package_ready ?? 0);
        return {
          value: b.batch_id,
          label: `${b.batch_id} (${demoCount} demo ready · ${b.ready_unsent} unsent / ${b.total})`,
        };
      });
    } else {
      // Follow-Up mode: show only batches that have follow-up due today, upcoming, or overdue
      const fupBatches = nonLostBatches.filter((b) => {
        const hasDueToday = (b.followup_due_today ?? 0) > 0;
        const hasOverdue = (b.followup_overdue ?? 0) > 0;
        const hasUpcoming = (b.followup_upcoming ?? 0) > 0;
        const hasTotalFup = (b.followup_count ?? 0) > 0;
        return hasDueToday || hasOverdue || hasUpcoming || hasTotalFup;
      });

      return fupBatches.map((b) => {
        const overdueCount = b.followup_overdue ?? 0;
        const dueTodayCount = b.followup_due_today ?? 0;
        const upcomingCount = b.followup_upcoming ?? 0;

        let statusLabel = "Upcoming";
        if (overdueCount > 0) {
          statusLabel = "Overdue";
        } else if (dueTodayCount > 0) {
          statusLabel = "Due Today";
        } else if (upcomingCount > 0) {
          statusLabel = "Upcoming";
        }

        const totalFup = overdueCount + dueTodayCount + upcomingCount || b.followup_count || b.sent;
        return {
          value: b.batch_id,
          label: `${b.batch_id} [${statusLabel}] (${totalFup} follow-ups)`,
        };
      });
    }
  }, [batchMeta, hubMode]);

  // Adjust selected batch when switching hub mode or when displayedBatchOptions change
  useEffect(() => {
    if (!displayedBatchOptions.length) {
      void Promise.resolve().then(() => {
        if (selectedBatchId !== null) {
          setSelectedBatchId(null);
        }
        setBatchClinics([]);
        setSelectedClinicId(null);
      });
      return;
    }
    const currentValid = displayedBatchOptions.some((opt) => opt.value === selectedBatchId);
    if (!currentValid) {
      void Promise.resolve().then(() => setSelectedBatchId(displayedBatchOptions[0].value));
    }
  }, [displayedBatchOptions, selectedBatchId]);

  // Check if any follow-ups exist across all batches in the workspace
  const hasAvailableFollowups = useMemo(() => {
    const allBatches = batchMeta?.batches || [];
    return allBatches.some((b) => {
      if (b.is_all_lost) return false;
      const dueToday = (b.followup_due_today ?? 0) > 0;
      const overdue = (b.followup_overdue ?? 0) > 0;
      const upcoming = (b.followup_upcoming ?? 0) > 0;
      const totalFup = (b.followup_count ?? 0) > 0;
      return dueToday || overdue || upcoming || totalFup;
    });
  }, [batchMeta]);

  // Handler to switch to Follow-Up tab: checks if any follow-ups are due/upcoming BEFORE switching
  const handleSwitchToFollowup = useCallback(() => {
    if (!hasAvailableFollowups) {
      notify("No follow-ups due or upcoming");
      return;
    }
    setHubMode("followup");
  }, [hasAvailableFollowups, notify]);

  // Stop loading and notify when in follow-up mode with 0 follow-ups
  const prevFollowupNotifiedRef = useRef<boolean>(false);
  useEffect(() => {
    if (hubMode === "followup") {
      const hasFollowups = displayedBatchOptions.length > 0;
      if (!hasFollowups) {
        void Promise.resolve().then(() => setBatchLoading(false));
        if (!prevFollowupNotifiedRef.current) {
          notify("No follow-ups due or upcoming");
          prevFollowupNotifiedRef.current = true;
        }
      } else {
        prevFollowupNotifiedRef.current = false;
      }
    } else {
      prevFollowupNotifiedRef.current = false;
    }
  }, [hubMode, displayedBatchOptions.length, notify]);

  return {
    batchMeta,
    selectedBatchId,
    setSelectedBatchId,
    batchLoading,
    rebalancing,
    batchClinics,
    channelTab,
    setChannelTab,
    hubMode,
    setHubMode,
    selectedClinicId,
    setSelectedClinicId,
    queueSearch,
    setQueueSearch,
    queueFilter,
    setQueueFilter,
    editPhone,
    setEditPhone,
    editWaMsg1,
    setEditWaMsg1,
    editWaMsg2,
    setEditWaMsg2,
    savingDeck,
    setSavingDeck,
    togglingSent,
    setTogglingSent,
    fetchBatchMeta,
    fetchBatchClinics,
    handleRebalance,
    displayedBatchOptions,
    hasAvailableFollowups,
    handleSwitchToFollowup,
  };
}
