/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api/client";
import { getPollingInterval } from "@/lib/utils/polling";
import { autopilotApi, leadsApi, settingsApi } from "@/api";
import { useSSE } from "@/hooks/useSSE";
import { useTheme } from "@/hooks/useTheme";
import { PipelineStepEvent } from "@/features/cockpit/types";
import { useSSEEvents } from "@/hooks/useSSEEvents";
import { useLeadMutations } from "@/hooks/useLeadMutations";
import {
  CopilotSuggestion,
  Hustle,
  Lead,
  MainTab,
  RunLog,
  SprintPlan,
  StockPlan,
} from "@/types";

import type {
  CRMTab, CRMContextType, AssistantHistoryItem, ToastState,
} from "./CRMContextTypes";
export type { CRMTab, CRMContextType };

export function useCRMOperations(p: any) {
  const {
    activeHustleId, activeHustle, notify, loadAll, appendTerminalLines,
    syncTerminalLogs, setActiveTerminalJob, setIsOutreachRunning,
    setActiveOutreachChannel, setActiveTab, setCockpitState,
    assistantPrompt, setAssistantPrompt, assistantMode,
    setAssistantHistory, setAssistantLoading,
  } = p;


  const handleTriggerRefill = useCallback(
    async (
      batchSize: number = 3,
      testingMode: boolean = false,
      locality?: string
    ) => {
      setActiveTerminalJob("7-Step Refill Batch");
      const modeTag = testingMode ? " [TESTING MODE: LIVE-ONLY / NO CACHE]" : "";
      appendTerminalLines([
        `[${new Date().toLocaleTimeString()}] [UI] >>> Triggered 'Run Refill Batch Now' (target=${batchSize}${locality ? `, locality=${locality}` : ""})${modeTag}...`,
      ]);
      try {
        notify(`Running 7-step Autopilot Refill Batch (target=${batchSize})${modeTag}...`);
        const res = await autopilotApi.triggerRefill({
          hustle_id: activeHustleId,
          batch_size: batchSize,
          testing_mode: testingMode,
          locality: locality,
        });
        await syncTerminalLogs();
        notify(`Refill completed: Run #${res.run_id} (${res.message || "Success"})`);
        await loadAll();
      } catch (err) {
        appendTerminalLines([
          `[${new Date().toLocaleTimeString()}] [ERROR] Refill failed: ${err instanceof Error ? err.message : "Unknown error"}`,
        ]);
        notify(err instanceof Error ? err.message : "Failed to trigger refill", "err");
        await loadAll();
      } finally {
        setActiveTerminalJob(null);
      }
    },
    [activeHustleId, appendTerminalLines, loadAll, notify, syncTerminalLogs]
  );

  const handleDayModeChange = useCallback(
    async (mode: "normal" | "away" | "off") => {
      try {
        await settingsApi.setDayMode(mode, activeHustleId);
        notify(`Day mode set to ${mode.toUpperCase()}`);
        loadAll();
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to change day mode", "err");
      }
    },
    [activeHustleId, loadAll, notify]
  );

  const handleSyncBatchLinks = useCallback(async () => {
    setActiveTerminalJob("Verify Links & Sync batch.json");
    appendTerminalLines([
      `[${new Date().toLocaleTimeString()}] [UI] >>> Triggered 'Verify Links & Sync batch.json'...`,
    ]);
    try {
      notify("Verifying HTTP 200 on all 4 client routes...");
      const res = await autopilotApi.syncBatchLinks(activeHustleId);
      await syncTerminalLogs();
      notify(`Self-check passed: ${res.verified}/${res.total} templates verified live & synced`);
      loadAll();
    } catch (err) {
      appendTerminalLines([
        `[${new Date().toLocaleTimeString()}] [ERROR] Link verification failed: ${err instanceof Error ? err.message : "Unknown error"}`,
      ]);
      notify(err instanceof Error ? err.message : "Failed to verify links", "err");
    } finally {
      setActiveTerminalJob(null);
    }
  }, [activeHustleId, appendTerminalLines, loadAll, notify, syncTerminalLogs]);

  const handleRunScout = useCallback(async () => {
    setActiveTerminalJob("1. Scout Agent");
    appendTerminalLines([
      `[${new Date().toLocaleTimeString()}] [UI] >>> Triggered '1. Scout Agent' (Discovery + IG/Email Enrichment)...`,
    ]);
    try {
      notify("Scout Agent running: Discovering no-website clinics & enriching IG/Email dossiers...");
      const res = await autopilotApi.runScoutAgent({
        hustle_id: activeHustleId,
        batch_size: 2,
      });
      await syncTerminalLogs();
      notify(`Scout complete: ${res.discovered_new} new clinics built, ${res.enriched_leads} dossiers enriched!`);
      loadAll();
    } catch (err) {
      appendTerminalLines([
        `[${new Date().toLocaleTimeString()}] [ERROR] Scout Agent failed: ${err instanceof Error ? err.message : "Unknown error"}`,
      ]);
      notify(err instanceof Error ? err.message : "Scout Agent failed", "err");
    } finally {
      setActiveTerminalJob(null);
    }
  }, [activeHustleId, appendTerminalLines, loadAll, notify, syncTerminalLogs]);

  const handleRunAuditor = useCallback(
    async (recordVideo: boolean = false) => {
      setActiveTerminalJob(recordVideo ? "2. Auditor Agent (QA + Record MP4)" : "2. Auditor Agent (HTTP 200 + Link MP4)");
      appendTerminalLines([
        `[${new Date().toLocaleTimeString()}] [UI] >>> Triggered '2. Auditor Agent' (${recordVideo ? "HTTP 200 Check + Playwright MP4 Recording" : "HTTP 200 Audit + Link MP4s"})...`,
      ]);
      try {
        notify(
          recordVideo
            ? "Auditor Agent running: Verifying HTTP 200 + recording MP4 walkthrough..."
            : "Auditor Agent running: Auditing all 4 routes & attaching MP4 videos..."
        );
        const res = await autopilotApi.runAuditorAgent({
          hustle_id: activeHustleId,
          record_video: recordVideo,
        });
        await syncTerminalLogs();
        notify(
          `Auditor complete: ${res.verified_links_count} links verified, ${res.attached_videos_count} MP4 videos linked/recorded!`
        );
        loadAll();
      } catch (err) {
        appendTerminalLines([
          `[${new Date().toLocaleTimeString()}] [ERROR] Auditor Agent failed: ${err instanceof Error ? err.message : "Unknown error"}`,
        ]);
        notify(err instanceof Error ? err.message : "Auditor Agent failed", "err");
      } finally {
        setActiveTerminalJob(null);
      }
    },
    [activeHustleId, appendTerminalLines, loadAll, notify, syncTerminalLogs]
  );

  const handleRunCloser = useCallback(
    async (
      channel: "whatsapp" | "instagram" | "email" = "whatsapp",
      dryRun: boolean = false,
      clinicId?: number,
      batchId?: string
    ) => {
      setActiveTerminalJob(`3. Closer Agent (${channel.toUpperCase()}${dryRun ? " DRY RUN" : ""})`);
      setIsOutreachRunning(true);
      setActiveOutreachChannel(channel);
      appendTerminalLines([
        `[${new Date().toLocaleTimeString()}] [UI] >>> Triggered '3. Closer Agent' (Channel=${channel}, DryRun=${dryRun}${clinicId ? `, ClinicID=${clinicId}` : ""}${batchId ? `, BatchID=${batchId}` : ""})...`,
      ]);
      try {
        notify(`Closer Agent running (${channel.toUpperCase()})...`);
        const res = await autopilotApi.runCloserAgent({
          hustle_id: activeHustleId,
          channel: channel,
          dry_run: dryRun,
          ...(clinicId != null ? { clinic_id: clinicId } : {}),
          ...(batchId ? { batch_id: batchId } : {}),
        });
        await syncTerminalLogs();
        notify(
          `Closer (${channel.toUpperCase()}) finished & drafted ${res.drafted_hot_followups} hot-viewer follow-ups!`
        );
        loadAll();
      } catch (err) {
        const isTimeoutOrAbort =
          err instanceof Error &&
          (err.message.includes("timed out") || err.message.includes("aborted"));
        appendTerminalLines([
          `[${new Date().toLocaleTimeString()}] [ERROR] Closer Agent failed: ${err instanceof Error ? err.message : "Unknown error"}`,
        ]);
        // If the fetch timed out / was aborted, the backend subprocess may still be running
        // during a WhatsApp pacing delay. Skip the error toast — SSE autopilot_stopped /
        // closer_complete events will reset state once the subprocess actually finishes.
        if (!isTimeoutOrAbort) {
          notify(err instanceof Error ? err.message : "Closer Agent failed", "err");
        }
      } finally {
        setActiveTerminalJob(null);
        // Guard: only reset outreach flags if the backend subprocess is actually done.
        // During a 183s WhatsApp pacing delay the process is still running even though
        // the HTTP request may have timed out or been aborted on the frontend.
        try {
          const state = await autopilotApi.getCockpitState(activeHustleId);
          if (!state.is_running) {
            setIsOutreachRunning(false);
            setActiveOutreachChannel(null);
          }
          // If still running, leave flags set. SSE autopilot_stopped / closer_complete
          // events (wired in useSSE above) will clear them when the process ends.
        } catch {
          // cockpit-state check failed — reset safely so the UI is never permanently stuck.
          setIsOutreachRunning(false);
          setActiveOutreachChannel(null);
        }
      }
    },
    [activeHustleId, appendTerminalLines, loadAll, notify, syncTerminalLogs]
  );

  const handleStopAutomation = useCallback(async () => {
    try {
      await autopilotApi.stop();
      setIsOutreachRunning(false);
      setActiveOutreachChannel(null);
      notify("Outreach automation stopped");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to stop outreach automation", "err");
    }
  }, [notify]);

  const handleConfirmCommitment = useCallback(
    async (commitmentId: number) => {
      try {
        await apiFetch(`/api/commitments/${commitmentId}/confirm`, {
          method: "POST",
        });
        notify("1-Tap Commitment confirmed & scheduled on calendar!");
        loadAll();
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to confirm commitment", "err");
      }
    },
    [loadAll, notify]
  );

  const handleAskDoSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!assistantPrompt.trim()) return;
      setAssistantLoading(true);
      const currentPrompt = assistantPrompt.trim();
      try {
        const res = await apiFetch<{
          mode: string;
          reply: string;
          citations?: Array<{ id: string; doc_type: string; lead_id?: number; snippet: string; rrf_score?: number }>;
          executed_actions?: Array<{ tool: string; badge?: string; result?: any; error?: string }>;
          pending_confirmation?: Array<any>;
          matched_leads: Array<{
            id: number;
            name: string;
            doctor: string;
            locality: string;
            stage_id: number;
            fit_score: number;
            intent_score: number;
            phone: string | null;
          }>;
          undo_available: boolean;
          undo_id: string | null;
        }>("/api/assistant/ask-do", {
          method: "POST",
          body: JSON.stringify({
            prompt: currentPrompt,
            hustle_id: activeHustleId,
            mode: "do",
          }),
          timeoutMs: 90000,
        });
        setAssistantHistory((prev: any) => [
          {
            id: `${Date.now()}`,
            mode: res.mode,
            prompt: currentPrompt,
            reply: res.reply,
            citations: res.citations || [],
            executed_actions: res.executed_actions || [],
            pending_confirmation: res.pending_confirmation || [],
            matched_leads: res.matched_leads || [],
            undo_available: res.undo_available,
            undo_id: res.undo_id,
          },
          ...prev,
        ]);
        setAssistantPrompt("");
        if (res.mode === "do" || (res.executed_actions && res.executed_actions.length > 0)) {
          loadAll();
        }
      } catch (err: any) {
        const isNotConfigured = err?.status === 503 || String(err?.message || "").includes("ai_not_configured");
        if (isNotConfigured) {
          notify("AI provider not configured. Please configure an AI provider in Settings.", "err");
        } else {
          notify(err instanceof Error ? err.message : "Assistant request failed", "err");
        }
      } finally {
        setAssistantLoading(false);
      }
    },
    [activeHustleId, assistantMode, assistantPrompt, loadAll, notify]
  );

  const handleAssistantUndo = useCallback(
    async (undoId: string | null, entryId: string) => {
      try {
        const res = await apiFetch<{ ok: boolean; message: string }>("/api/assistant/undo", {
          method: "POST",
          body: JSON.stringify({ undo_id: undoId }),
        });
        notify(res.message || "Action undone!");
        setAssistantHistory((prev: any) =>
          prev.map((item: any) => (item.id === entryId ? { ...item, undone: true, undo_available: false } : item))
        );
        loadAll();
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to undo action", "err");
      }
    },
    [loadAll, notify]
  );


  return {
    handleTriggerRefill, handleDayModeChange, handleSyncBatchLinks,
    handleRunScout, handleRunAuditor, handleRunCloser, handleStopAutomation,
    handleConfirmCommitment, handleAskDoSubmit, handleAssistantUndo,
  };
}
