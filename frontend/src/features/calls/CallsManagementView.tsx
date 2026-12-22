"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useCRM } from "@/context/CRMContext";
import { apiFetch } from "@/lib/api/client";
import { leadsApi } from "@/api/leadsApi";
import { CallContextBar } from "./CallContextBar";
import { CallPrepBattlecard } from "./CallPrepBattlecard";
import { CallLogForm } from "./CallLogForm";
import { PreviousCallLogs, StructuredCall } from "./PreviousCallLogs";

const formatDoctorName = (name?: string | null): string => {
  if (!name || !name.trim()) return "Doctor";
  const trimmed = name.trim();
  if (/^dr\.?\s+/i.test(trimmed)) {
    return trimmed;
  }
  return `Dr. ${trimmed}`;
};

interface CallBrief {
  lead_id: number;
  clinic_name: string;
  doctor_name: string;
  prep_brief: string;
}

export function CallsManagementView() {
  const {
    leads,
    selectedLeadId,
    setSelectedLeadId,
    activeHustle,
    handleStageChange,
    notify,
    loadAll,
  } = useCRM();

  const [activeCallLeadId, setActiveCallLeadId] = useState<number | null>(() => {
    return selectedLeadId || (leads[0]?.id ?? null);
  });

  useEffect(() => {
    if (selectedLeadId && selectedLeadId !== activeCallLeadId) {
      setActiveCallLeadId(selectedLeadId);
    }
  }, [selectedLeadId, activeCallLeadId]);

  useEffect(() => {
    if (!activeCallLeadId && leads.length > 0) {
      setActiveCallLeadId(leads[0].id);
    }
  }, [leads, activeCallLeadId]);

  const activeLead = useMemo(
    () => leads.find((l) => l.id === activeCallLeadId) || leads[0] || null,
    [leads, activeCallLeadId]
  );

  const [comboOpen, setComboOpen] = useState(false);
  const [comboSearch, setComboSearch] = useState("");
  const comboRef = useRef<HTMLDivElement>(null);
  const comboInputRef = useRef<HTMLInputElement>(null);

  const filteredLeads = useMemo(() => {
    if (!comboSearch.trim()) return leads;
    const q = comboSearch.toLowerCase();
    return leads.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.doctor_name ?? "").toLowerCase().includes(q) ||
        (l.locality ?? "").toLowerCase().includes(q) ||
        (l.primary_phone ?? "").toLowerCase().includes(q)
    );
  }, [leads, comboSearch]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (comboRef.current && !comboRef.current.contains(e.target as Node)) {
        setComboOpen(false);
        setComboSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSelectClinic = useCallback(
    (leadId: number) => {
      setActiveCallLeadId(leadId);
      setComboOpen(false);
      setComboSearch("");
    },
    []
  );

  const mostInteractedTheme = useMemo(() => {
    if (!activeLead?.events || activeLead.events.length === 0) return null;
    const scores: Record<string, number> = { modern: 0, premium: 0, warm: 0 };
    for (const ev of activeLead.events) {
      const text = `${ev.design_chosen || ""} ${ev.section || ""} ${ev.event_type || ""}`.toLowerCase();
      const dur = ev.duration_seconds || 20;
      if (text.includes("modern")) scores.modern += dur;
      if (text.includes("premium")) scores.premium += dur;
      if (text.includes("warm")) scores.warm += dur;
    }
    const maxVal = Math.max(scores.modern, scores.premium, scores.warm);
    if (maxVal === 0) return null;
    if (scores.modern === maxVal) return "modern";
    if (scores.premium === maxVal) return "premium";
    return "warm";
  }, [activeLead?.events]);

  const demoEngagement = useMemo(() => {
    if (!activeLead) return null;
    const events = activeLead.events || [];
    if (events.length > 0) {
      const latest = [...events].sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      )[0];
      const themeName = latest.design_chosen
        ? latest.design_chosen.charAt(0).toUpperCase() + latest.design_chosen.slice(1)
        : "Demo";
      const dur = latest.duration_seconds ? `${latest.duration_seconds}s` : "";
      return `Viewed ${themeName}${dur ? ` • ${dur}` : ""}`;
    }
    const viewsCount = (activeLead as any).demo_views_count;
    if (viewsCount) {
      return `${viewsCount} Demo Views`;
    }
    return "No demo views yet";
  }, [activeLead]);

  const [callBrief, setCallBrief] = useState<CallBrief | null>(null);
  const [loadingBrief, setLoadingBrief] = useState<boolean>(false);
  const [copiedBrief, setCopiedBrief] = useState<boolean>(false);
  const [checkedBriefItems, setCheckedBriefItems] = useState<Record<number, boolean>>({});
  const [activeRebuttalId, setActiveRebuttalId] = useState<string | null>(null);

  useEffect(() => {
    setCheckedBriefItems({});
    setActiveRebuttalId(null);
  }, [activeLead?.id]);

  const fetchCallBrief = useCallback(async (leadId: number, forceRegenerate = false) => {
    setLoadingBrief(true);
    try {
      const url = forceRegenerate ? `/api/leads/${leadId}/call-brief?force_regenerate=true` : `/api/leads/${leadId}/call-brief`;
      const res = await apiFetch<CallBrief>(url, { timeoutMs: 60000 });
      setCallBrief(res);
    } catch (err: any) {
      const isNotConfigured = err?.status === 503 || String(err?.message || "").includes("ai_not_configured");
      if (isNotConfigured) {
        notify("AI provider not configured. Please configure an AI provider in Settings.", "err");
      } else {
        notify(err instanceof Error ? err.message : "Failed to generate call brief", "err");
      }
      setCallBrief(null);
    } finally {
      setLoadingBrief(false);
    }
  }, [notify]);

  const toggleBriefItem = (index: number) => {
    setCheckedBriefItems((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const handleCopyBrief = () => {
    if (!callBrief?.prep_brief) return;
    navigator.clipboard.writeText(callBrief.prep_brief);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
    notify("Call preparation brief copied to clipboard", "ok");
  };

  const [callsList, setCallsList] = useState<StructuredCall[]>([]);
  const [expandedCallId, setExpandedCallId] = useState<number | null>(null);

  const loadCallsForLead = useCallback(async (lead: any) => {
    const inlineCalls: StructuredCall[] = Array.isArray((lead as any)?.calls) ? (lead as any).calls : [];
    if (inlineCalls.length > 0) {
      setCallsList(inlineCalls);
      setExpandedCallId(inlineCalls[0]?.id ?? null);
    } else {
      setCallsList([]);
      setExpandedCallId(null);
    }

    try {
      const loaded = await apiFetch<StructuredCall[]>(`/api/leads/${lead.id}/calls`);
      const arr = Array.isArray(loaded) ? loaded : [];
      setCallsList(arr);
      // Default most recent call log to expanded
      if (arr.length > 0) {
        setExpandedCallId(arr[0].id);
      } else {
        setExpandedCallId(null);
      }
    } catch {
      if (inlineCalls.length === 0) setCallsList([]);
    }
  }, []);

  useEffect(() => {
    if (!activeLead) return;
    const cached = (activeLead as any)?.custom_fields?.cached_call_brief;
    if (cached && cached.prep_brief) {
      setCallBrief({
        lead_id: activeLead.id,
        clinic_name: activeLead.name,
        doctor_name: activeLead.doctor_name,
        prep_brief: cached.prep_brief,
      });
    } else {
      setCallBrief(null);
    }
    loadCallsForLead(activeLead);
  }, [activeLead?.id, loadCallsForLead, activeLead]);

  const latestCall = callsList[0] || null;
  const hasUnresolvedFromLastCall = Boolean(
    latestCall &&
      ((latestCall.commitments && latestCall.commitments.length > 0) ||
        (latestCall.objections && latestCall.objections.length > 0))
  );

  const [rawText, setRawText] = useState<string>("");
  const [durationSeconds, setDurationSeconds] = useState<number>(180);
  const [outcome, setOutcome] = useState<string>("connected");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Stopwatch state
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const toggleStopwatch = () => {
    if (isTimerRunning) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsTimerRunning(false);
    } else {
      setIsTimerRunning(true);
      timerRef.current = setInterval(() => {
        setDurationSeconds((prev) => prev + 1);
      }, 1000);
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  // Next Follow-up Scheduler state
  const [followUpDate, setFollowUpDate] = useState<string>("");
  const [followUpNote, setFollowUpNote] = useState<string>("");

  const handleQuickFollowUp = (daysAhead: number, hour = 17) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    d.setHours(hour, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    const localIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    setFollowUpDate(localIso);
    if (!followUpNote.trim()) {
      setFollowUpNote("Follow-up call with doctor on website demo");
    }
  };

  const handleInsertQuickNote = (phrase: string) => {
    setRawText((prev) => {
      const clean = prev.trim();
      return clean ? `${clean}\n• ${phrase}` : `• ${phrase}`;
    });
    const el = document.getElementById("raw-transcript-input");
    el?.focus();
  };

  const handleLogCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() || !activeLead) {
      notify("Please enter the raw call transcript or notes", "err");
      return;
    }

    if (isTimerRunning) {
      toggleStopwatch();
    }

    setIsSubmitting(true);
    try {
      const payload = {
        raw_text: rawText.trim(),
        duration_seconds: Number(durationSeconds) || 0,
        outcome,
      };

      const res = await apiFetch<StructuredCall>(`/api/leads/${activeLead.id}/calls`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setCallsList((prev) => [res, ...prev]);
      setExpandedCallId(res.id);
      setRawText("");

      if (followUpDate) {
        try {
          await leadsApi.update(activeLead.id, {
            next_action: followUpNote.trim() || "Follow-up call with doctor",
            next_action_due_at: new Date(followUpDate).toISOString(),
          });
          setFollowUpDate("");
          setFollowUpNote("");
        } catch {
          // Non-blocking follow-up update
        }
      }

      notify(`Call structured successfully for ${activeLead.name}!`, "ok");
      await loadAll();
      await fetchCallBrief(activeLead.id);
    } catch (err: any) {
      notify(err.message || "Failed to log call", "err");
    } finally {
      setIsSubmitting(false);
    }
  };

  const parsedBriefLines = useMemo(() => {
    const raw = callBrief?.prep_brief || "";
    if (!raw.trim()) return [];
    return raw.split("\n").filter((line) => line.trim().length > 0);
  }, [callBrief?.prep_brief]);

  return (
    <div className="h-full flex flex-col overflow-hidden gap-3 text-slate-900 dark:text-zinc-100">
      <CallContextBar
        activeLead={activeLead}
        activeCallLeadId={activeCallLeadId}
        stages={activeHustle?.stages}
        filteredLeads={filteredLeads}
        comboOpen={comboOpen}
        setComboOpen={setComboOpen}
        comboSearch={comboSearch}
        setComboSearch={setComboSearch}
        comboRef={comboRef}
        comboInputRef={comboInputRef}
        handleSelectClinic={handleSelectClinic}
        handleStageChange={handleStageChange}
        demoEngagement={demoEngagement}
        mostInteractedTheme={mostInteractedTheme}
        setSelectedLeadId={setSelectedLeadId}
        formatDoctorName={formatDoctorName}
      />

      {/* 2. MAIN 2-COLUMN WORKSPACE */}
      {activeLead && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-6 items-start">
            {/* LEFT COLS: Pre-Call Prep Brief Battlecard + Log Call Form */}
            <div className="lg:col-span-7 space-y-5">
              <CallPrepBattlecard
                activeLead={activeLead}
                formatDoctorName={formatDoctorName}
                copiedBrief={copiedBrief}
                handleCopyBrief={handleCopyBrief}
                loadingBrief={loadingBrief}
                fetchCallBrief={fetchCallBrief}
                hasUnresolvedFromLastCall={hasUnresolvedFromLastCall}
                latestCall={latestCall}
                parsedBriefLines={parsedBriefLines}
                checkedBriefItems={checkedBriefItems}
                toggleBriefItem={toggleBriefItem}
                activeRebuttalId={activeRebuttalId}
                setActiveRebuttalId={setActiveRebuttalId}
              />

              <CallLogForm
                outcome={outcome}
                setOutcome={setOutcome}
                durationSeconds={durationSeconds}
                setDurationSeconds={setDurationSeconds}
                isTimerRunning={isTimerRunning}
                toggleStopwatch={toggleStopwatch}
                rawText={rawText}
                setRawText={setRawText}
                handleInsertQuickNote={handleInsertQuickNote}
                followUpDate={followUpDate}
                setFollowUpDate={setFollowUpDate}
                setFollowUpNote={setFollowUpNote}
                handleQuickFollowUp={handleQuickFollowUp}
                isSubmitting={isSubmitting}
                handleLogCall={handleLogCall}
              />
            </div>

            <PreviousCallLogs
              leadName={activeLead.name}
              callsList={callsList}
              expandedCallId={expandedCallId}
              setExpandedCallId={setExpandedCallId}
            />
          </div>
        </div>
      )}
    </div>
  );
}
