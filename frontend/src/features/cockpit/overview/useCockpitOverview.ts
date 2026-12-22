"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useCRM } from "@/context/CRMContext";
import { apiFetch } from "@/lib/api/client";
import { autopilotApi, type AutopilotStatusResponse } from "@/api/autopilotApi";
import { AttentionData, DailyTask, DEFAULT_DAILY_TASKS, exportTelemetryReport, isLeadLost } from "./overviewHelpers";

export function useCockpitOverview() {
  const {
    leads,
    runs,
    activeHustleId,
    activeHustle,
    globalAutomationEnabled,
    toggleGlobalAutomation,
    bufferHealthPct,
    latestPipelineStep,
    syncTerminalLogs,
    openInboxForLead,
    openLogCallModal,
    setSelectedLeadId,
    notify,
  } = useCRM();

  // Telemetry state
  const [attentionData, setAttentionData] = useState<AttentionData | null>(null);
  const [cockpitState, setCockpitState] = useState<AutopilotStatusResponse | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeDayIndex, setActiveDayIndex] = useState<number>(6); // Default to today (index 6)
  const [engineActionLoading, setEngineActionLoading] = useState<string | null>(null);

  // Daily Tasks state persisted in localStorage
  const [tasks, setTasks] = useState<DailyTask[]>(() => {
    if (typeof window === "undefined") return DEFAULT_DAILY_TASKS;
    try {
      const saved = localStorage.getItem("cockpit_daily_tasks_v1");
      return saved ? JSON.parse(saved) : DEFAULT_DAILY_TASKS;
    } catch {
      return DEFAULT_DAILY_TASKS;
    }
  });
  const [newTaskInput, setNewTaskInput] = useState("");

  const handleToggleTask = (id: string) => {
    setTasks((prev) => {
      const updated = prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
      try {
        localStorage.setItem("cockpit_daily_tasks_v1", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskInput.trim()) return;
    const newTask: DailyTask = {
      id: `task-${Date.now()}`,
      text: newTaskInput.trim(),
      done: false,
    };
    setTasks((prev) => {
      const updated = [...prev, newTask];
      try {
        localStorage.setItem("cockpit_daily_tasks_v1", JSON.stringify(updated));
      } catch {}
      return updated;
    });
    setNewTaskInput("");
  };

  const tasksDoneCount = tasks.filter((t) => t.done).length;

  // 1. Fetch real attention and cockpit state from API
  const fetchTelemetry = useCallback(async () => {
    try {
      setIsRefreshing(true);
      const [attRes, stateRes] = await Promise.allSettled([
        apiFetch<AttentionData>(`/api/cockpit/attention?hustle_id=${activeHustleId}`),
        autopilotApi.getCockpitState(activeHustleId),
      ]);

      if (attRes.status === "fulfilled") {
        setAttentionData(attRes.value);
      }
      if (stateRes.status === "fulfilled") {
        setCockpitState(stateRes.value);
      }
    } catch {
      // Graceful fallback to local lead state
    } finally {
      setIsRefreshing(false);
    }
  }, [activeHustleId]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchTelemetry());
  }, [fetchTelemetry]);

  const handleManualRefresh = async () => {
    await Promise.all([fetchTelemetry(), syncTerminalLogs()]);
    notify("Cockpit telemetry refreshed", "ok");
  };

  // 2. Real metric calculations (excluding CLOSED_LOST from active totals)
  const activeLeads = useMemo(() => leads.filter((l) => !isLeadLost(l)), [leads]);
  const lostLeadsCount = useMemo(() => leads.filter(isLeadLost).length, [leads]);
  const totalClinics = activeLeads.length;

  const phoneReadyCount = useMemo(
    () => activeLeads.filter((l) => Boolean(l.primary_phone)).length,
    [activeLeads]
  );

  const demosBuiltCount = useMemo(
    () =>
      activeLeads.filter((l) => l.packages && l.packages.length > 0).length,
    [activeLeads]
  );

  const dispatchedCount = useMemo(
    () =>
      activeLeads.filter((l) =>
        l.messages?.some((m) => m.direction === "outbound") || (l.stage_id >= 4 && l.stage_id <= 7)
      ).length,
    [activeLeads]
  );

  const dncBlockedCount = useMemo(
    () => leads.filter((l) => l.do_not_contact || l.is_archived).length,
    [leads]
  );

  const unrepliedCount = attentionData?.unreplied_messages?.length ?? 0;
  const followupCount = attentionData?.followup_required?.length ?? 0;
  const attentionCount = unrepliedCount + followupCount;

  // 3. Real 7-Day activity buckets
  const weeklyData = useMemo(() => {
    const days: Array<{
      date: Date;
      label: string;
      demos: number;
      sent: number;
    }> = [];

    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const weekdayLetter = d.toLocaleDateString("en-US", { weekday: "narrow" });

      const dayRuns = runs.filter(
        (r) => r.started_at && r.started_at.startsWith(dateStr)
      ).length;

      const dayPackages = leads.filter((l) =>
        l.packages?.some((p) => p.created_at && p.created_at.startsWith(dateStr))
      ).length;

      let dayMessages = 0;
      leads.forEach((l) => {
        l.messages?.forEach((m) => {
          if (
            m.direction === "outbound" &&
            m.created_at &&
            m.created_at.startsWith(dateStr)
          ) {
            dayMessages++;
          }
        });
      });

      days.push({
        date: d,
        label: i === 0 ? "Today" : weekdayLetter,
        demos: dayRuns + dayPackages,
        sent: dayMessages,
      });
    }

    return days;
  }, [leads, runs]);

  // Scaled SVG coordinates for 7-day activity curve
  const chartMetrics = useMemo(() => {
    const maxVal = Math.max(
      1,
      ...weeklyData.map((d) => Math.max(d.demos, d.sent))
    );

    const getX = (idx: number) => 15 + idx * ((280 - 30) / 6);
    const getY = (val: number) => 82 - (val / maxVal) * 58;

    const demoPoints = weeklyData.map((d, idx) => ({
      x: getX(idx),
      y: getY(d.demos),
    }));

    const sentPoints = weeklyData.map((d, idx) => ({
      x: getX(idx),
      y: getY(d.sent),
    }));

    const buildPath = (pts: Array<{ x: number; y: number }>) => {
      if (pts.length === 0) return "";
      let path = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const cx = (p0.x + p1.x) / 2;
        path += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
      }
      return path;
    };

    return {
      maxVal,
      demoPoints,
      sentPoints,
      demoPath: buildPath(demoPoints),
      sentPath: buildPath(sentPoints),
    };
  }, [weeklyData]);

  const activeDayStats = weeklyData[activeDayIndex] || weeklyData[6];
  const activeMarkerX = chartMetrics.demoPoints[activeDayIndex]?.x ?? 250;

  // 4. Real Pipeline Coverage Percentages
  const phonePct = totalClinics > 0 ? Math.round((phoneReadyCount / totalClinics) * 100) : 0;
  const demoPct = totalClinics > 0 ? Math.round((demosBuiltCount / totalClinics) * 100) : 0;
  const outreachPct = totalClinics > 0 ? Math.round((dispatchedCount / totalClinics) * 100) : 0;
  const overallReadinessPct =
    totalClinics > 0
      ? Math.round(phonePct * 0.35 + demoPct * 0.35 + outreachPct * 0.3)
      : 0;

  // 5. Real Priority Attention / Queue leads
  const priorityQueue = useMemo(() => {
    const list: Array<{
      leadId: number;
      name: string;
      doctor: string;
      locality: string;
      phone: string;
      reason: string;
      isUnreplied: boolean;
      created: string;
    }> = [];

    attentionData?.unreplied_messages?.forEach((card) => {
      list.push({
        leadId: card.lead_id,
        name: card.name,
        doctor: card.doctor_name || "Doctor / Owner",
        locality: card.locality || card.city || "NCR",
        phone: card.primary_phone || "",
        reason: card.attention_reason || "Unreplied message",
        isUnreplied: true,
        created: "Awaiting Reply",
      });
    });

    attentionData?.followup_required?.forEach((card) => {
      if (list.length < 4 && !list.some((i) => i.leadId === card.lead_id)) {
        list.push({
          leadId: card.lead_id,
          name: card.name,
          doctor: card.doctor_name || "Doctor / Owner",
          locality: card.locality || card.city || "NCR",
          phone: card.primary_phone || "",
          reason: card.next_action || card.attention_reason || "Scheduled Follow-up",
          isUnreplied: false,
          created: card.next_action_due_at ? "Due Soon" : "Pending",
        });
      }
    });

    if (list.length < 2 && activeLeads.length > 0) {
      const candidates = activeLeads.filter(
        (l) => !list.some((item) => item.leadId === l.id)
      );
      candidates.slice(0, 2 - list.length).forEach((l) => {
        list.push({
          leadId: l.id,
          name: l.name,
          doctor: l.doctor_name || "Doctor / Owner",
          locality: l.locality || l.city || "Delhi NCR",
          phone: l.primary_phone || "",
          reason:
            l.packages && l.packages.length > 0
              ? "Demo ready for dispatch"
              : "Demo package pending build",
          isUnreplied: false,
          created: l.created_at
            ? new Date(l.created_at).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })
            : "Queued",
        });
      });
    }

    return list;
  }, [attentionData, activeLeads]);

  // 6. Real JSON Telemetry Export
  const handleExportTelemetry = () => {
    exportTelemetryReport({
      activeHustleId,
      totalClinics,
      phoneReadyCount,
      demosBuiltCount,
      dispatchedCount,
      dncBlockedCount,
      overallReadinessPct,
      bufferHealthPct,
      globalAutomationEnabled,
      cockpitState,
      attentionData,
      runs,
    });
    notify("Exported telemetry JSON successfully", "ok");
  };

  // 7. Engine execution helpers
  const isDiscoveryRunning = Boolean(
    cockpitState?.is_running &&
      (cockpitState?.active_task?.toLowerCase().includes("scout") ||
        cockpitState?.active_task?.toLowerCase().includes("discovery") ||
        latestPipelineStep?.step_name === "DISCOVERY")
  );

  const isFactoryRunning = Boolean(
    cockpitState?.is_running &&
      (cockpitState?.active_task?.toLowerCase().includes("auditor") ||
        cockpitState?.active_task?.toLowerCase().includes("build") ||
        cockpitState?.active_task?.toLowerCase().includes("factory") ||
        latestPipelineStep?.step_name === "SCAFFOLD" ||
        latestPipelineStep?.step_name === "WALKTHROUGH")
  );

  const isOutreachRunning = Boolean(
    cockpitState?.is_running &&
      (cockpitState?.active_task?.toLowerCase().includes("closer") ||
        cockpitState?.active_task?.toLowerCase().includes("outreach") ||
        latestPipelineStep?.step_name === "REVIEW_TRAY")
  );

  const handleStopEngine = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setEngineActionLoading("stop");
      await autopilotApi.stop();
      await fetchTelemetry();
      notify("Engine run stopped", "ok");
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Failed to stop engine", "err");
    } finally {
      setEngineActionLoading(null);
    }
  };

  const handleStartDiscovery = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setEngineActionLoading("discovery");
      notify("Launching Discovery Scout agent...", "ok");
      await autopilotApi.runScoutAgent({ hustle_id: activeHustleId, batch_size: 5 });
      await fetchTelemetry();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Failed to run scout", "err");
    } finally {
      setEngineActionLoading(null);
    }
  };

  const handleStartFactory = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setEngineActionLoading("factory");
      notify("Launching Demo Factory recording...", "ok");
      await autopilotApi.runAuditorAgent({ hustle_id: activeHustleId, record_video: true });
      await fetchTelemetry();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Failed to run auditor", "err");
    } finally {
      setEngineActionLoading(null);
    }
  };

  const handleStartOutreach = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setEngineActionLoading("outreach");
      const isDryRun = activeHustle?.channel_limits?.dry_run !== false;
      notify(`Launching Outreach Closer agent (${isDryRun ? "Dry-Run" : "Live"})...`, "ok");
      await autopilotApi.runCloserAgent({
        hustle_id: activeHustleId,
        channel: "whatsapp",
        dry_run: isDryRun,
      });
      await fetchTelemetry();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Failed to run closer", "err");
    } finally {
      setEngineActionLoading(null);
    }
  };

  return {
    leads, runs, activeHustleId, activeHustle, globalAutomationEnabled,
    setSelectedLeadId, notify, toggleGlobalAutomation,
    openInboxForLead, openLogCallModal, latestPipelineStep, bufferHealthPct,
    attentionData, cockpitState, isRefreshing, activeDayIndex, setActiveDayIndex,
    engineActionLoading, tasks, newTaskInput, setNewTaskInput,
    handleToggleTask, handleAddTask, tasksDoneCount, fetchTelemetry, handleManualRefresh,
    activeLeads, lostLeadsCount, totalClinics, phoneReadyCount, demosBuiltCount,
    dispatchedCount, dncBlockedCount, unrepliedCount, followupCount, attentionCount,
    weeklyData, chartMetrics, activeDayStats, activeMarkerX,
    phonePct, demoPct, outreachPct, overallReadinessPct, priorityQueue,
    handleExportTelemetry, isDiscoveryRunning, isFactoryRunning, isOutreachRunning,
    handleStopEngine, handleStartDiscovery, handleStartFactory, handleStartOutreach,
  };
}
