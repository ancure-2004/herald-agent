/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useCallback, useEffect, useMemo } from "react";
import { ApiError, apiFetch } from "@/lib/api/client";
import { getPollingInterval } from "@/lib/utils/polling";
import { autopilotApi, leadsApi, settingsApi } from "@/api";
import {
  SprintPlan,
  StockPlan,
} from "@/types";

import type {
  CRMTab, CRMContextType, } from "./CRMContextTypes";
export type { CRMTab, CRMContextType };

export function useCRMData(p: any) {
  const {
    activeHustleId, hustles, setHustles, leads, setLeads,
    setArchivedLeads, setArchivedLoaded, setArchivedLoading,
    archivedReqIdRef,     setRuns, setTerminalLogs, stockPlan, setStockPlan,
    setSprintPlan, setCopilotSuggestions, setLoading, setIsBackendOffline,
    setGlobalAutomationEnabledState,     searchQuery, activeSmartView, archivedLoaded, isBackendOffline, activeTerminalJob, terminalLogs,
    notify, selectedLeadId,     globalAutomationEnabled,     lastLogSeqRef, terminalContainerRef,
  } = p;


  const checkBackendHealth = useCallback(async (): Promise<boolean> => {
    try {
      await apiFetch<{ status?: string }>("/api/health", {
        timeoutMs: 5000,
        skipDedupe: true,
        disableCache: true,
      });
      setIsBackendOffline(false);
      return true;
    } catch {
      setIsBackendOffline(true);
      return false;
    }
  }, [setIsBackendOffline]);

  // Sync global automation state from backend settings on mount
  useEffect(() => {
    settingsApi
      .getAutomation()
      .then((data) => {
        if (typeof data.automation_enabled === "boolean") {
          setGlobalAutomationEnabledState(data.automation_enabled);
        }
      })
      .catch(() => {});
  }, [setGlobalAutomationEnabledState]);

  const toggleGlobalAutomation = useCallback(async () => {
    const nextVal = !globalAutomationEnabled;
    setGlobalAutomationEnabledState(nextVal);
    try {
      await settingsApi.updateAutomation({ automation_enabled: nextVal });
      notify(
        nextVal
          ? "Global Automation ON: Outbound messages queue for Playwright sender"
          : "Global Automation OFF: Outbound messages open direct wa.me links",
        "ok"
      );
    } catch {
      setGlobalAutomationEnabledState(!nextVal);
      notify("Failed to update global automation settings", "err");
    }
  }, [globalAutomationEnabled, notify, setGlobalAutomationEnabledState]);

  const setGlobalAutomationEnabled = useCallback(
    async (enabled: boolean) => {
      setGlobalAutomationEnabledState(enabled);
      try {
        await settingsApi.updateAutomation({ automation_enabled: enabled });
      } catch {
        setGlobalAutomationEnabledState(!enabled);
        notify("Failed to update global automation settings", "err");
      }
    },
    [notify, setGlobalAutomationEnabledState]
  );

  const activeHustle = useMemo(
    () => hustles.find((h: any) => h.id === activeHustleId) || hustles[0] || null,
    [hustles, activeHustleId]
  );

  const bufferHealthPct = useMemo(() => {
    return stockPlan?.required_ready_packages
      ? Math.min(100, Math.round(((stockPlan.current_ready_packages ?? 0) / stockPlan.required_ready_packages) * 100))
      : 100;
  }, [stockPlan]);

  const selectedLead = useMemo(
    () => leads.find((l: any) => l.id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  const appendTerminalLines = useCallback((lines: string[]) => {
    if (!lines.length) return;
    setTerminalLogs((prev: any) => {
      const next = [...prev];
      for (const l of lines) {
        if (l && next[next.length - 1] !== l) {
          next.push(l);
        }
      }
      return next.slice(-300);
    });
  }, [setTerminalLogs]);

  const syncTerminalLogs = useCallback(async () => {
    try {
      const res = await apiFetch<{
        logs: Array<{ seq: number; line: string }>;
        latest_seq: number;
      }>(`/api/terminal/logs?since_seq=${lastLogSeqRef.current}`);
      if (res.logs && res.logs.length > 0) {
        const newLines: string[] = [];
        for (const item of res.logs) {
          if (item.seq > lastLogSeqRef.current) {
            lastLogSeqRef.current = item.seq;
            newLines.push(item.line);
          }
        }
        appendTerminalLines(newLines);
      }
    } catch {
      // ignore
    }
  }, [appendTerminalLines, lastLogSeqRef]);

  const loadAll = useCallback(async () => {
    try {
      const [hList, lList, sPlan, spPlan, rList] = await Promise.all([
        settingsApi.listHustles(),
        leadsApi.list({
          hustle_id: activeHustleId,
          smart_view: "all_active",
          search: searchQuery,
        }),
        apiFetch<StockPlan>(`/api/stock-plan?hustle_id=${activeHustleId}`),
        apiFetch<SprintPlan>(`/api/sprint?hustle_id=${activeHustleId}`),
        autopilotApi.listRuns(activeHustleId),
      ]);
      setHustles(hList);
      setLeads(lList);
      setStockPlan(sPlan);
      setSprintPlan(spPlan);
      setRuns(rList);
      setIsBackendOffline(false);
    } catch (err: unknown) {
      if (
        (err instanceof ApiError && (err.status === 408 || err.code === "NETWORK_ERROR" || err.code === "TIMEOUT_ERROR")) ||
        (typeof navigator !== "undefined" && !navigator.onLine)
      ) {
        setIsBackendOffline(true);
      }
      notify(err instanceof Error ? err : "Failed to load CRM data", "err");
    } finally {
      setLoading(false);
    }
  }, [activeHustleId, searchQuery, notify, setHustles, setIsBackendOffline, setLeads, setLoading, setRuns, setSprintPlan, setStockPlan]);

  // Lazy-load archived leads cache on demand when smart_view=archived is clicked
  useEffect(() => {
    const isArchived = activeSmartView === "archived" || activeSmartView === "archived_dnc";
    if (isArchived && activeHustleId && !archivedLoaded) {
      const reqId = ++archivedReqIdRef.current;
      setArchivedLoading(true);
      leadsApi
        .list({
          hustle_id: activeHustleId,
          smart_view: "archived",
          include_archived: true,
        })
        .then((data) => {
          if (reqId === archivedReqIdRef.current) {
            setArchivedLeads(data);
            setArchivedLoaded(true);
          }
        })
        .catch((err) => {
          if (reqId === archivedReqIdRef.current) {
            notify(err instanceof Error ? err : "Failed to load archived leads", "err");
          }
        })
        .finally(() => {
          if (reqId === archivedReqIdRef.current) {
            setArchivedLoading(false);
          }
        });
    }
  }, [activeSmartView, activeHustleId, archivedLoaded, notify, archivedReqIdRef, setArchivedLeads, setArchivedLoaded, setArchivedLoading]);

  // Invalidate archived leads cache when switching hustle
  useEffect(() => {
    archivedReqIdRef.current++;
    setArchivedLoading(false);
    setArchivedLoaded(false);
    setArchivedLeads([]);
  }, [activeHustleId, archivedReqIdRef, setArchivedLeads, setArchivedLoaded, setArchivedLoading]);

  const refreshArchivedLeads = useCallback(async () => {
    if (!activeHustleId) return;
    const reqId = ++archivedReqIdRef.current;
    setArchivedLoading(true);
    try {
      const data = await leadsApi.list({
        hustle_id: activeHustleId,
        smart_view: "archived",
        include_archived: true,
      });
      if (reqId === archivedReqIdRef.current) {
        setArchivedLeads(data);
        setArchivedLoaded(true);
      }
    } catch (err) {
      if (reqId === archivedReqIdRef.current) {
        notify(err instanceof Error ? err : "Failed to load archived leads", "err");
      }
    } finally {
      if (reqId === archivedReqIdRef.current) {
        setArchivedLoading(false);
      }
    }
  }, [activeHustleId, notify, archivedReqIdRef, setArchivedLeads, setArchivedLoaded, setArchivedLoading]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Listen to browser network connectivity changes
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOffline = () => setIsBackendOffline(true);
    const handleOnline = () => {
      checkBackendHealth().then((isUp) => {
        if (isUp) {
          loadAll();
          notify("Network reconnected. Syncing live CRM data.", "ok");
        }
      });
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [checkBackendHealth, loadAll, notify, setIsBackendOffline]);

  // Periodic health check & reconnection polling with network and visibility backoff when offline
  useEffect(() => {
    if (!isBackendOffline) return;
    let timer: NodeJS.Timeout | null = null;
    let isCancelled = false;

    const scheduleRecheck = () => {
      if (isCancelled) return;
      const interval = getPollingInterval(8000, 25000);
      timer = setTimeout(async () => {
        const isUp = await checkBackendHealth();
        if (isUp) {
          loadAll();
          notify("Backend connection restored.", "ok");
        } else {
          scheduleRecheck();
        }
      }, interval);
    };

    scheduleRecheck();

    return () => {
      isCancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isBackendOffline, checkBackendHealth, loadAll, notify]);

  // Reply Copilot loader
  useEffect(() => {
    if (!selectedLeadId) {
      setCopilotSuggestions([]);
      return;
    }
    leadsApi
      .getReplyCopilot(selectedLeadId)
      .then((suggs) => setCopilotSuggestions(suggs))
      .catch(() => setCopilotSuggestions([]));
  }, [selectedLeadId, setCopilotSuggestions]);

  // Terminal poller during active jobs with network and visibility backoff
  useEffect(() => {
    if (!activeTerminalJob) return;
    let timer: NodeJS.Timeout | null = null;
    let isCancelled = false;

    const scheduleNext = () => {
      if (isCancelled || !activeTerminalJob) return;
      const interval = getPollingInterval(350, 1500);
      timer = setTimeout(async () => {
        try {
          await syncTerminalLogs();
        } finally {
          scheduleNext();
        }
      }, interval);
    };

    scheduleNext();

    return () => {
      isCancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [activeTerminalJob, syncTerminalLogs]);

  // Auto-scroll terminal
  useEffect(() => {
    if (terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop = terminalContainerRef.current.scrollHeight;
    }
  }, [terminalLogs, terminalContainerRef]);


  return {
    checkBackendHealth, toggleGlobalAutomation, setGlobalAutomationEnabled,
    appendTerminalLines, syncTerminalLogs, loadAll, refreshArchivedLeads,
    activeHustle, bufferHealthPct, selectedLead,
  };
}
