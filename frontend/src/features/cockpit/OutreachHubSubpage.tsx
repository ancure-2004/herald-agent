"use client";

import React, { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { Select } from "@/components/ui/Select";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Layers,
  Mail,
  MessageCircle,
  Play,
  RefreshCw,
  RotateCw,
  Send,
  Square,
  Sparkles,
  Search,
  Copy,
  Save,
  Phone,
  Video,
  RotateCcw,
  Link2,
} from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { apiFetch } from "@/lib/api/client";
import { autopilotApi } from "@/api/autopilotApi";
import { OutreachConsole } from "./outreach/OutreachConsole";
import {
  BatchInfo,
  BatchMeta,
  BatchClinic,
  ChannelKey,
  QueueFilter,
  getOldestBatchId,
  postJson,
} from "./outreachHubHelpers";
import { OutreachHubWorkspace } from "./OutreachHubWorkspace";
import { OutreachHubQueuePanel } from "./OutreachHubQueuePanel";
import { OutreachHubLauncherBar } from "./OutreachHubLauncherBar";

export function OutreachHubSubpage() {
  const {
    stockPlan,
    notify,
    handleRunCloser,
    activeHustleId,
    activeHustle,
    setSelectedLeadId,
    isOutreachRunning,
    activeOutreachChannel,
    handleStopAutomation,
  } = useCRM();

  const dryRunMode = activeHustle?.channel_limits?.dry_run !== false;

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
    fetchBatchMeta();
  }, [fetchBatchMeta]);

  // Whenever selected batch changes, load its clinics
  useEffect(() => {
    if (selectedBatchId) {
      fetchBatchClinics(selectedBatchId);
    }
  }, [selectedBatchId, fetchBatchClinics]);

  // Refresh batch meta after outreach finishes
  useEffect(() => {
    if (!isOutreachRunning) {
      if (selectedBatchId) {
        fetchBatchClinics(selectedBatchId);
      } else {
        fetchBatchMeta();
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
      if (selectedBatchId !== null) {
        setSelectedBatchId(null);
      }
      setBatchClinics([]);
      setSelectedClinicId(null);
      return;
    }
    const currentValid = displayedBatchOptions.some((opt) => opt.value === selectedBatchId);
    if (!currentValid) {
      setSelectedBatchId(displayedBatchOptions[0].value);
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
        setBatchLoading(false);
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

  const activeBatchInfo = batchMeta?.batches.find((b) => b.batch_id === selectedBatchId) ?? null;
  const effectiveBatchId = selectedBatchId ?? (displayedBatchOptions.length ? displayedBatchOptions[0].value : undefined);

  // Dynamic next clinic targets
  const nextWaClinic = useMemo<BatchClinic | null>(() => {
    const unsent = batchClinics.filter((c) => !c.is_sent);
    return unsent.find((c) => c.primary_phone || c.phone) ?? unsent[0] ?? null;
  }, [batchClinics]);

  const nextEmailClinic = useMemo<BatchClinic | null>(() => {
    const unsent = batchClinics.filter((c) => !c.is_sent);
    return unsent.find((c) => c.email) ?? unsent[0] ?? null;
  }, [batchClinics]);

  const nextIgClinic = useMemo<BatchClinic | null>(() => {
    const unsent = batchClinics.filter((c) => !c.is_sent);
    return unsent.find((c) => c.ig_handle) ?? unsent[0] ?? null;
  }, [batchClinics]);

  const batchPrefix = effectiveBatchId ?? "BATCH-??";

  const queueTitle = useMemo(() => {
    if (!effectiveBatchId) return "Batch Queue";
    const numMatch = effectiveBatchId.match(/(\d+)/);
    if (numMatch) {
      return `Batch ${parseInt(numMatch[1], 10)} Queue`;
    }
    return `${effectiveBatchId} Queue`;
  }, [effectiveBatchId]);

  const waTargetLabel = useMemo(() => {
    if (batchClinics.length === 0) return `${batchPrefix} · No clinics`;
    if (!nextWaClinic) return `${batchPrefix} · All Sent ✓`;
    return `${batchPrefix} · ${nextWaClinic.name}`;
  }, [batchClinics, nextWaClinic, batchPrefix]);

  const emailTargetLabel = useMemo(() => {
    if (batchClinics.length === 0) return `${batchPrefix} · No clinics`;
    if (!nextEmailClinic) return `${batchPrefix} · All Sent ✓`;
    return `${batchPrefix} · ${nextEmailClinic.name}`;
  }, [batchClinics, nextEmailClinic, batchPrefix]);

  const igTargetLabel = useMemo(() => {
    if (batchClinics.length === 0) return `${batchPrefix} · No clinics`;
    if (!nextIgClinic) return `${batchPrefix} · All Sent ✓`;
    if (nextIgClinic.ig_handle) {
      const handle = nextIgClinic.ig_handle.replace(/^@/, "");
      return `${batchPrefix} · @${handle}`;
    }
    return `${batchPrefix} · ${nextIgClinic.name}`;
  }, [batchClinics, nextIgClinic, batchPrefix]);

  // Telemetry counts
  const waSent = stockPlan?.today_channel_sends?.whatsapp ?? 0;
  const waLimit = stockPlan?.channel_limits?.whatsapp ?? 0;
  const waPct = Math.min(100, Math.round((waSent / (waLimit || 1)) * 100));

  const emailSent = stockPlan?.today_channel_sends?.email ?? 0;
  const emailLimit = stockPlan?.channel_limits?.email ?? 0;
  const emailPct = Math.min(100, Math.round((emailSent / (emailLimit || 1)) * 100));

  const igSent = stockPlan?.today_channel_sends?.instagram ?? 0;
  const igLimit = stockPlan?.channel_limits?.instagram ?? 0;
  const igPct = Math.min(100, Math.round((igSent / (igLimit || 1)) * 100));

  const selectedClinic = useMemo<BatchClinic | null>(
    () => batchClinics.find((c) => c.id === selectedClinicId) ?? null,
    [batchClinics, selectedClinicId]
  );

  // Helper to determine if a clinic is due for follow-up (3.4)
  const isClinicDueFollowup = useCallback((c: BatchClinic) => {
    if (c.stage_slug === "viewed_demo" || c.stage_slug === "replied") return true;
    if (c.needs_followup) return true;
    const nowTs = Date.now();
    if (c.next_followup_at && new Date(c.next_followup_at).getTime() <= nowTs) return true;
    if (c.next_action_due_at && new Date(c.next_action_due_at).getTime() <= nowTs) return true;
    // If pitch was already sent, it's in the follow-up flow
    return Boolean(c.is_sent);
  }, []);

  // Simplified queue filter: Outreach vs Follow-Up switcher + search/status
  const filteredClinics = useMemo<BatchClinic[]>(() => {
    const q = queueSearch.trim().toLowerCase();
    return batchClinics.filter((c) => {
      // In outreach mode: show ONLY demo-ready leads (do not show unbuilt discovered leads with no video)
      if (hubMode === "outreach") {
        const isDemoReady = c.stage_slug !== "discovered" || c.has_video || Boolean(c.video_file_path);
        if (!isDemoReady) return false;
      }

      // 3.4 Switcher filter:
      if (hubMode === "followup") {
        if (!isClinicDueFollowup(c)) return false;
      }

      if (queueFilter === "sent" && !c.is_sent) return false;
      if (queueFilter === "unsent" && c.is_sent) return false;
      if (!q) return true;
      const haystack = [c.name, c.doctor, c.locality, c.primary_phone, c.phone, c.ig_handle]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [batchClinics, queueSearch, queueFilter, hubMode, isClinicDueFollowup]);

  const syncDeckFrom = useCallback((c: BatchClinic) => {
    setEditPhone(c.primary_phone || c.phone || "");
    if (hubMode === "followup") {
      const doc = c.doctor ? (c.doctor.startsWith("Dr.") ? c.doctor : `Dr. ${c.doctor}`) : "Doctor";
      const fupMsg1 = `Namaste ${doc} Ji,\n\nDid you get a chance to check the 3 custom mobile preview designs we built for ${c.name}?`;
      const fupMsg2 = `A quick link to view them again: ${c.demo_url || `http://localhost:3001/demo/${c.slug}`}\n\nLet us know if you'd prefer any tweaks or have a favorite layout!`;
      setEditWaMsg1(c.wa_msg1 ? c.wa_msg1 : fupMsg1);
      setEditWaMsg2(c.wa_msg2 ? c.wa_msg2 : fupMsg2);
    } else {
      setEditWaMsg1(c.wa_msg1 || "");
      setEditWaMsg2(c.wa_msg2 || "");
    }
  }, [hubMode]);

  // Auto-select first clinic when batch or filtered clinics load
  useEffect(() => {
    if (filteredClinics.length === 0) {
      setSelectedClinicId(null);
      return;
    }
    setSelectedClinicId((prev) =>
      prev !== null && filteredClinics.some((c) => c.id === prev) ? prev : filteredClinics[0].id
    );
  }, [filteredClinics]);

  useEffect(() => {
    if (selectedClinic) syncDeckFrom(selectedClinic);
  }, [selectedClinicId, selectedClinic, syncDeckFrom]);

  const copyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        notify(`${label} copied`);
      } catch {
        notify("Copy failed", "err");
      }
    },
    [notify]
  );

  const saveContact = async () => {
    if (!selectedClinic) return;
    setSavingDeck(true);
    try {
      await postJson("/api/update-clinic-contact", {
        id: selectedClinic.id,
        primary_phone: editPhone,
        email: selectedClinic.email || "",
        ig_handle: selectedClinic.ig_handle || "",
        target_channel: selectedClinic.target_channel || "whatsapp",
      });
      notify("Phone updated successfully");
      await fetchBatchClinics(effectiveBatchId || selectedClinic.batch_id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save phone failed", "err");
    } finally {
      setSavingDeck(false);
    }
  };

  const saveMessages = async () => {
    if (!selectedClinic) return;
    setSavingDeck(true);
    try {
      await postJson("/api/update-messages", {
        id: selectedClinic.id,
        wa_msg1: editWaMsg1,
        wa_msg2: editWaMsg2,
        email_subject: selectedClinic.email_subject || "",
        email_body: selectedClinic.email_body || "",
        ig_dm_invite: selectedClinic.ig_dm_invite || "",
      });
      notify("WhatsApp messages saved for this clinic");
      await fetchBatchClinics(effectiveBatchId || selectedClinic.batch_id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save messages failed", "err");
    } finally {
      setSavingDeck(false);
    }
  };

  const resetMessages = async () => {
    if (!selectedClinic) return;
    setSavingDeck(true);
    try {
      await postJson("/api/reset-messages", { id: selectedClinic.id });
      const targetBatch = effectiveBatchId || selectedClinic.batch_id;
      const res = await apiFetch<BatchMeta & { clinics: BatchClinic[] }>(
        `/api/batch?hustle_id=${activeHustleId}&batch_id=${encodeURIComponent(targetBatch)}`
      );
      const clinics = Array.isArray(res.clinics) ? res.clinics : [];
      setBatchClinics(clinics);
      const fresh = clinics.find((c) => c.id === selectedClinic.id);
      if (fresh) syncDeckFrom(fresh);
      notify("Messages reset to default");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Reset failed", "err");
    } finally {
      setSavingDeck(false);
    }
  };

  const toggleSent = async () => {
    if (!selectedClinic) return;
    setTogglingSent(true);
    try {
      if (selectedClinic.is_sent) {
        await postJson("/api/unmark-sent", { id: selectedClinic.id, channel: selectedClinic.target_channel });
        notify("Marked as unsent");
      } else {
        await postJson("/api/mark-sent", { id: selectedClinic.id, channel: selectedClinic.target_channel });
        notify("Marked as sent ✓");
      }
      await fetchBatchClinics(effectiveBatchId || selectedClinic.batch_id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "err");
    } finally {
      setTogglingSent(false);
    }
  };

  // Keyboard action: Open WhatsApp with Message 1
  const handleOpenWhatsApp = useCallback(() => {
    if (!selectedClinic) return;
    const rawPhone = editPhone || selectedClinic.primary_phone || selectedClinic.phone || "";
    const cleanPhone = rawPhone.replace(/\D/g, "");
    if (!cleanPhone) {
      notify("No phone number available for this clinic", "err");
      return;
    }
    const msg = editWaMsg1;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
    notify("Opened WhatsApp with Message 1 pre-filled");
  }, [selectedClinic, editPhone, editWaMsg1, notify]);

  // Keyboard action: Copy Video recording to clipboard
  const handleCopyVideo = useCallback(async () => {
    if (!selectedClinic) return;
    try {
      const res = await apiFetch<{
        ok: boolean;
        path?: string;
        filename?: string;
        file_url?: string;
        copied_system?: boolean;
        message?: string;
      }>(`/api/leads/${selectedClinic.id}/copy-video`, { method: "POST" });

      if (res?.path) {
        try {
          await navigator.clipboard.writeText(res.path);
        } catch {
          // Non-fatal
        }
        notify(`Video file copied (${res.filename || "MP4"}). Ready to paste!`);
      } else {
        notify("No walkthrough video found for this clinic", "err");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Copy video failed", "err");
    }
  }, [selectedClinic, notify]);

  // Keyboard action: Copy Message 2
  const handleCopyMessage2 = useCallback(async () => {
    if (!selectedClinic) return;
    const msg = editWaMsg2;
    if (!msg) {
      notify("Message 2 is empty", "err");
      return;
    }
    await copyText(msg, "Message 2");
  }, [selectedClinic, editWaMsg2, copyText, notify]);

  // Keyboard action: Mark as Sent and advance
  const handleMarkSentAndAdvance = useCallback(async () => {
    if (!selectedClinic) return;
    setTogglingSent(true);
    try {
      const wasSent = selectedClinic.is_sent;
      if (wasSent) {
        await postJson("/api/unmark-sent", { id: selectedClinic.id, channel: selectedClinic.target_channel });
        notify("Marked as unsent");
      } else {
        await postJson("/api/mark-sent", { id: selectedClinic.id, channel: selectedClinic.target_channel });
        notify("Marked as sent ✓");

        // Auto-advance to next clinic in current list
        const currentIndex = filteredClinics.findIndex((c) => c.id === selectedClinic.id);
        if (currentIndex !== -1 && currentIndex + 1 < filteredClinics.length) {
          setSelectedClinicId(filteredClinics[currentIndex + 1].id);
        }
      }
      await fetchBatchClinics(effectiveBatchId || selectedClinic.batch_id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "err");
    } finally {
      setTogglingSent(false);
    }
  }, [selectedClinic, filteredClinics, fetchBatchClinics, effectiveBatchId, notify]);

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable) {
          return;
        }
      }

      if (!selectedClinic) return;

      if (e.key === "1") {
        e.preventDefault();
        handleOpenWhatsApp();
      } else if (e.key === "2") {
        e.preventDefault();
        handleCopyVideo();
      } else if (e.key === "3") {
        e.preventDefault();
        handleCopyMessage2();
      } else if (e.key === "4" || e.code === "Space") {
        e.preventDefault();
        handleMarkSentAndAdvance();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedClinic, handleOpenWhatsApp, handleCopyVideo, handleCopyMessage2, handleMarkSentAndAdvance]);

  const handleSimulateSend = (channel: "WA" | "EMAIL" | "FALLBACK") => {
    if (channel === "WA") {
      handleRunCloser("whatsapp", dryRunMode, undefined, effectiveBatchId);
      notify(`Dispatched WhatsApp ${dryRunMode ? "dry-run" : "live"} payload (${effectiveBatchId ?? "auto"})!`);
    } else if (channel === "EMAIL") {
      handleRunCloser("email", dryRunMode, undefined, effectiveBatchId);
      notify(`Sent cold email ${dryRunMode ? "preview" : "outbound"} (${effectiveBatchId ?? "auto"})!`);
    } else {
      handleRunCloser("instagram", dryRunMode, undefined, effectiveBatchId);
      notify("Executed Instagram DM fallback rule successfully!");
    }
  };

  return (
    <div className="space-y-4">
      <OutreachHubLauncherBar
        dryRunMode={dryRunMode} hubMode={hubMode} setHubMode={setHubMode}
        handleSwitchToFollowup={handleSwitchToFollowup} effectiveBatchId={effectiveBatchId}
        sentCount={activeBatchInfo?.sent ?? 0} totalCount={activeBatchInfo?.total ?? batchClinics.length}
        isOutreachRunning={isOutreachRunning} handleStopAutomation={handleStopAutomation}
        selectedBatchId={selectedBatchId} setSelectedBatchId={setSelectedBatchId}
        batchLoading={batchLoading} displayedBatchOptions={displayedBatchOptions}
        onReload={() => { if (selectedBatchId) { fetchBatchClinics(selectedBatchId); } else { fetchBatchMeta(); } }}
        rebalancing={rebalancing} handleRebalance={handleRebalance}
      />

      {/* 2. Unified Kestrel-Style 2-Pane Outreach Automation Console */}
      <OutreachConsole
        activeBatchId={effectiveBatchId ?? "BATCH-01"}
        channelTab={channelTab}
        onChannelTabChange={setChannelTab}
        allowedChannels={activeHustle?.allowed_channels}
        dryRunMode={dryRunMode}
        isOutreachRunning={isOutreachRunning}
        activeOutreachChannel={activeOutreachChannel}
        handleSimulateSend={handleSimulateSend}
        handleStopAutomation={handleStopAutomation}
        waSent={waSent}
        waLimit={waLimit}
        waPct={waPct}
        waTargetLabel={waTargetLabel}
        emailSent={emailSent}
        emailLimit={emailLimit}
        emailPct={emailPct}
        emailTargetLabel={emailTargetLabel}
        igSent={igSent}
        igLimit={igLimit}
        igPct={igPct}
        igTargetLabel={igTargetLabel}
      />

      {/* 3. Main Workspace: Left-Side Clinic Message Card + Right-Side Compact Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <OutreachHubWorkspace
          selectedClinic={selectedClinic}
          hubMode={hubMode}
          hasDisplayedBatches={displayedBatchOptions.length > 0}
          filteredClinicsCount={filteredClinics.length}
          batchLoading={batchLoading}
          editPhone={editPhone}
          setEditPhone={setEditPhone}
          saveContact={saveContact}
          savingDeck={savingDeck}
          setSelectedLeadId={setSelectedLeadId}
          toggleSent={toggleSent}
          togglingSent={togglingSent}
          handleCopyVideo={handleCopyVideo}
          editWaMsg1={editWaMsg1}
          setEditWaMsg1={setEditWaMsg1}
          editWaMsg2={editWaMsg2}
          setEditWaMsg2={setEditWaMsg2}
          copyText={copyText}
          handleCopyMessage2={handleCopyMessage2}
          saveMessages={saveMessages}
          resetMessages={resetMessages}
          handleOpenWhatsApp={handleOpenWhatsApp}
          handleMarkSentAndAdvance={handleMarkSentAndAdvance}
          handleRunCloser={handleRunCloser}
          dryRunMode={dryRunMode}
          effectiveBatchId={effectiveBatchId}
        />

        <OutreachHubQueuePanel
          queueTitle={queueTitle}
          filteredClinics={filteredClinics}
          totalBatchClinics={batchClinics.length}
          queueSearch={queueSearch}
          setQueueSearch={setQueueSearch}
          queueFilter={queueFilter}
          setQueueFilter={setQueueFilter}
          hubMode={hubMode}
          selectedClinicId={selectedClinicId}
          setSelectedClinicId={setSelectedClinicId}
        />
      </div>
    </div>
  );
}
