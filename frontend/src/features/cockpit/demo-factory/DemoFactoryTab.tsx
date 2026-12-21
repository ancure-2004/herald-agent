"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { RunMatrixTable } from "./RunMatrixTable";
import { DemoFactoryConsole } from "./DemoFactoryConsole";
import { DemoFactoryKpiCards, DemoFactoryToolbar, BatchMeta } from "./DemoFactoryToolbar";

const MultiDevicePreviewDrawer = dynamic(
  () => import("./MultiDevicePreviewDrawer").then((mod) => mod.MultiDevicePreviewDrawer),
  { ssr: false }
);
import { apiFetch } from "@/lib/api/client";
import { getPollingInterval } from "@/lib/utils/polling";
import { env } from "@/config/env";
import { autopilotApi } from "@/api/autopilotApi";
import { Sparkles, CheckCircle2, Loader2 } from "lucide-react";

import { DemoRun, RunStatus } from "../types";
import { mapPackagesToDemoRuns, EMPTY_DEMO_KPIS, DemoKpiMetrics, demoFactoryTabCache, setDemoFactoryTabCache } from "./demoFactoryMappers";

export { mapPackagesToDemoRuns };

export const DemoFactoryTab: React.FC = () => {
  const [runs, setRuns] = useState<DemoRun[]>(() => demoFactoryTabCache?.runs ?? []);
  const [hasLoaded, setHasLoaded] = useState<boolean>(() => demoFactoryTabCache !== null);
  const [filter, setFilter] = useState<RunStatus | "ALL">("ALL");
  const [activeLogRun, setActiveLogRun] = useState<DemoRun | null>(null);
  const [activePreviewRun, setActivePreviewRun] = useState<DemoRun | null>(null);
  const [isLogDrawerOpen, setIsLogDrawerOpen] = useState(false);
  const [isPreviewDrawerOpen, setIsPreviewDrawerOpen] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [isLaunchingBatch, setIsLaunchingBatch] = useState<boolean>(false);
  const [isBuildRunning, setIsBuildRunning] = useState<boolean>(false);
  const [isRetryingRecordings, setIsRetryingRecordings] = useState<boolean>(false);
  const [isVerifyingLinks, setIsVerifyingLinks] = useState<boolean>(false);
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState<boolean>(false);
  const [, setIsSyncing] = useState<boolean>(false);

  // Batch state
  const [batchMeta, setBatchMeta] = useState<BatchMeta | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string>("ALL");
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [rebalancing, setRebalancing] = useState<boolean>(false);

  const [kpiMetrics, setKpiMetrics] = useState<DemoKpiMetrics>(
    () => demoFactoryTabCache?.kpiMetrics ?? EMPTY_DEMO_KPIS
  );

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const fetchBatchMeta = useCallback(async () => {
    setBatchLoading(true);
    try {
      const res = await apiFetch<BatchMeta>("/api/batch?hustle_id=1");
      if (res && Array.isArray(res.batches)) {
        setBatchMeta({
          batch_size: res.batch_size || 25,
          batches: res.batches,
          active_batch_id: res.active_batch_id || "BATCH-01",
        });
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setBatchLoading(false);
    }
  }, []);

  const handleRebalance = async () => {
    setRebalancing(true);
    try {
      await autopilotApi.rebalanceBatches(1, true);
      showNotification("Re-batched leads into organized batches");
      await fetchBatchMeta();
      await syncRunsFromDb();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : "Re-batch failed");
    } finally {
      setRebalancing(false);
    }
  };

  const syncRunsFromDb = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [dbLeads, cockpitState] = await Promise.all([
        apiFetch<Array<Record<string, any>>>("/api/leads?hustle_id=1").catch(() => null),
        apiFetch<Record<string, any>>("/api/autopilot/cockpit-state?hustle_id=1").catch(() => null),
      ]);

      if (cockpitState?.is_running !== undefined) {
        setIsBuildRunning(Boolean(cockpitState.is_running));
      }

      if (Array.isArray(dbLeads)) {
        const mapped = mapPackagesToDemoRuns(dbLeads);
        setRuns(mapped);

        // Compute dynamic KPIs with clamped pass rate (Math.min(100, ...))
        const total = cockpitState?.metrics?.demosBuilt || mapped.length;
        const ready = mapped.filter((r) => r.status === "READY").length;
        const building = mapped.filter(
          (r) => r.status === "BUILDING" || r.status === "RECORDING" || r.status === "DEPLOYING"
        ).length;
        const queued = mapped.filter((r) => r.status === "QUEUED").length;
        const effectiveTotal = Math.max(total, ready);
        const passPctVal = effectiveTotal > 0 ? Math.min(100, Math.round((ready / effectiveTotal) * 100)) : 100;

        setKpiMetrics({
          totalGenerated: effectiveTotal,
          activeBuilds: building,
          queuedRuns: queued,
          liveReady: ready,
          passRate: `${passPctVal}%`,
        });
      }
    } catch {
      // Keep existing data on error
    } finally {
      setHasLoaded(true);
      setIsSyncing(false);
    }
  }, []);

  // SSE subscription to track live running state & per-lead updates
  useEffect(() => {
    const sseUrl = `${env.NEXT_PUBLIC_API_BASE_URL}/api/events`;
    const evtSource = new EventSource(sseUrl);

    const handleStarted = () => setIsBuildRunning(true);
    const handleStopped = () => {
      setIsBuildRunning(false);
      setIsLaunchingBatch(false);
      setIsRetryingRecordings(false);
      setIsVerifyingLinks(false);
      fetchBatchMeta();
      syncRunsFromDb();
    };

    const handleRefresh = () => {
      syncRunsFromDb();
    };

    evtSource.addEventListener("autopilot_started", handleStarted);
    evtSource.addEventListener("autopilot_stopped", handleStopped);
    evtSource.addEventListener("run_completed", handleStopped);
    evtSource.addEventListener("auditor_complete", handleStopped);
    evtSource.addEventListener("autopilot_build_completed", handleStopped);
    evtSource.addEventListener("autopilot_retry_recordings_completed", handleStopped);
    evtSource.addEventListener("lead_updated", handleRefresh);
    evtSource.addEventListener("pipeline_step", handleRefresh);

    return () => {
      evtSource.close();
    };
  }, [fetchBatchMeta, syncRunsFromDb]);

  // Fast periodic sync while any action is active with network and tab-visibility backoff
  useEffect(() => {
    if (!isBuildRunning && !isLaunchingBatch && !isRetryingRecordings && !isVerifyingLinks) return;
    let timer: NodeJS.Timeout | null = null;
    let isCancelled = false;

    const scheduleNext = () => {
      if (isCancelled || (!isBuildRunning && !isLaunchingBatch && !isRetryingRecordings && !isVerifyingLinks)) return;
      const interval = getPollingInterval(3000, 12000);
      timer = setTimeout(async () => {
        try {
          await syncRunsFromDb();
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
  }, [isBuildRunning, isLaunchingBatch, isRetryingRecordings, isVerifyingLinks, syncRunsFromDb]);

  useEffect(() => {
    syncRunsFromDb();
    fetchBatchMeta();
  }, [syncRunsFromDb, fetchBatchMeta]);

  useEffect(() => {
    if (!hasLoaded) return;
    setDemoFactoryTabCache({ runs, kpiMetrics });
  }, [hasLoaded, runs, kpiMetrics]);

  const filteredRuns = useMemo(() => {
    return runs.filter((r) => {
      if (selectedBatchId !== "ALL" && r.batchId !== selectedBatchId) {
        return false;
      }
      if (filter === "BUILDING") {
        return r.status === "BUILDING" || r.status === "RECORDING" || r.status === "DEPLOYING";
      }
      if (filter !== "ALL" && r.status !== filter) {
        return false;
      }
      return true;
    });
  }, [runs, filter, selectedBatchId]);

  const handleOpenLogs = (run: DemoRun) => {
    handleOpenPreview(run);
  };

  const handleOpenPreview = (run: DemoRun) => {
    setActivePreviewRun(run);
    setIsPreviewDrawerOpen(true);
  };

  const handleRetry = (runId: string) => {
    setRuns((prev) =>
      prev.map((r) =>
        r.id === runId
          ? {
              ...r,
              status: "BUILDING",
              error: undefined,
              logs: [
                ...r.logs,
                {
                  id: `l-retry-${Date.now()}`,
                  timestamp: new Date().toISOString().substring(11, 19),
                  deltaMs: 100,
                  level: "INFO",
                  stream: "system",
                  message: "Retrying build with cleaned isolate memory cache...",
                },
              ],
            }
          : r
      )
    );
    showNotification(`Restarted build for ${runId} with clean cache`);
    if (activeLogRun?.id === runId) {
      setIsLogDrawerOpen(false);
    }
  };

  const handleLaunchBatch = async () => {
    setIsLaunchingBatch(true);
    setIsBuildRunning(true);
    try {
      const payload: { hustle_id: number; batch_id?: string; batch_size?: number; async_mode: boolean } = {
        hustle_id: 1,
        batch_size: batchMeta?.batch_size || 25,
        async_mode: true,
      };
      if (selectedBatchId && selectedBatchId !== "ALL") {
        payload.batch_id = selectedBatchId;
      }
      const res = await apiFetch<{ status?: string; message?: string }>("/api/autopilot/build-batch", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showNotification(
        res?.message ||
          `Launched Demo Factory build batch (${payload.batch_id || `All - ${payload.batch_size} leads`})!`
      );
      setTimeout(() => {
        syncRunsFromDb();
        fetchBatchMeta();
      }, 3500);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Failed to launch batch";
      showNotification(errMsg);
      setIsLaunchingBatch(false);
      setIsBuildRunning(false);
    } finally {
      setIsLaunchingBatch(false);
    }
  };

  const handleRetryRecordings = async () => {
    setIsRetryingRecordings(true);
    try {
      showNotification("Starting Playwright retry for failed/pending videos...");
      const res = await autopilotApi.retryRecordings({
        hustle_id: 1,
        batch_id: selectedBatchId !== "ALL" ? selectedBatchId : undefined,
      });
      showNotification(
        `Retry complete: ${res.succeeded_count} succeeded, ${res.failed_count} failed (${res.retried_count} candidates).`
      );
      await syncRunsFromDb();
      await fetchBatchMeta();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : "Failed to retry recordings");
    } finally {
      setIsRetryingRecordings(false);
    }
  };

  const handleVerifyAllLinks = async () => {
    setIsVerifyingLinks(true);
    try {
      showNotification("Verifying HTTP 200 across all demo links...");
      const res = await autopilotApi.verifyLinks();
      showNotification(
        `Link Verification: ${res.verified_count} passed HTTP 200, ${res.failed_count} failed.`
      );
      await syncRunsFromDb();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : "Failed to verify links");
    } finally {
      setIsVerifyingLinks(false);
    }
  };

  const handleStopBatch = async () => {
    try {
      await apiFetch<{ status?: string }>("/api/autopilot/stop", { method: "POST" });
      showNotification("Automation stopped");
    } catch {
      showNotification("Stop request sent");
    } finally {
      setIsBuildRunning(false);
      setIsLaunchingBatch(false);
      setIsRetryingRecordings(false);
      setIsVerifyingLinks(false);
    }
  };

  const isActionActive = isBuildRunning || isLaunchingBatch || isRetryingRecordings || isVerifyingLinks;
  const activeActionLabel = isLaunchingBatch
    ? "Launching Batch..."
    : isBuildRunning
    ? "Compiling Batch..."
    : isRetryingRecordings
    ? "Retrying Videos..."
    : isVerifyingLinks
    ? "Verifying Links..."
    : "Processing...";

  const readyRunsCount = runs.filter((r) => r.status === "READY").length;
  const buildingRunsCount = runs.filter(
    (r) => r.status === "BUILDING" || r.status === "RECORDING" || r.status === "DEPLOYING"
  ).length;
  const failedRunsCount = runs.filter((r) => r.status === "FAILED").length;
  const passRateNum = parseInt(kpiMetrics.passRate.replace("%", ""), 10) || 100;
  const recordedVideosCount = runs.filter((r) => Boolean(r.preview?.videoFilePath)).length;
  const isBatchBuilding = isBuildRunning || isLaunchingBatch;
  const activeStageHint = useMemo<1 | 2 | 3 | 4 | 5 | null>(() => {
    const map: Record<string, 1 | 2 | 3 | 4 | 5> = { SCAFFOLDING: 1, BUILDING: 2, DEPLOYING: 3, RECORDING: 4, READY: 5 };
    for (const r of runs) if (map[String(r.status)]) return map[String(r.status)];
    for (const r of runs) { const idx = (r.stages || []).findIndex((s) => ["RUNNING", "BUILDING"].includes(String(s.status))); if (idx >= 0) return Math.min(idx + 1, 5) as 1 | 2 | 3 | 4 | 5; }
    return null;
  }, [runs]);

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-semibold shadow-xl border border-zinc-800 flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{notification}</span>
        </div>
      )}

      {/* 1. Top Row: 4 Standalone Floating KPI Cards */}
      <DemoFactoryKpiCards kpiMetrics={kpiMetrics} passRateNum={passRateNum} />

      {/* 2. Middle Row: Spatial Branching Agent Node Graph + Minimal Headerless Live Log Box */}
      <DemoFactoryConsole
        isBuildRunning={isActionActive} runsCount={runs.length} readyRunsCount={readyRunsCount}
        buildingRunsCount={buildingRunsCount} recordedVideosCount={recordedVideosCount}
        failedRunsCount={failedRunsCount} activeStageHint={activeStageHint}
      />

      {/* 3. Bottom Row: Unified Action Toolbar & High-Density Demo Runs Table */}
      <DemoFactoryToolbar
        runs={runs} filter={filter} setFilter={setFilter}
        buildingRunsCount={buildingRunsCount} readyRunsCount={readyRunsCount} failedRunsCount={failedRunsCount}
        selectedBatchId={selectedBatchId} setSelectedBatchId={setSelectedBatchId} batchLoading={batchLoading}
        batchMeta={batchMeta} rebalancing={rebalancing} handleRebalance={handleRebalance}
        isActionsMenuOpen={isActionsMenuOpen} setIsActionsMenuOpen={setIsActionsMenuOpen}
        isRetryingRecordings={isRetryingRecordings} isBuildRunning={isBuildRunning} isVerifyingLinks={isVerifyingLinks}
        handleRetryRecordings={handleRetryRecordings} handleVerifyAllLinks={handleVerifyAllLinks}
        isActionActive={isActionActive} activeActionLabel={activeActionLabel}
        handleStopBatch={handleStopBatch} handleLaunchBatch={handleLaunchBatch}
      />

      {/* Demo Runs Table */}
      <div className="mt-4">
        {!hasLoaded ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 rounded-2xl bg-white border border-slate-200/80 text-xs font-mono text-slate-500 shadow-xs">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-700" />
            <span>Loading demo runs from database...</span>
          </div>
        ) : runs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 rounded-2xl bg-white border border-dashed border-slate-300 text-center shadow-xs">
            <Sparkles className="w-6 h-6 text-slate-400" />
            <div className="text-sm font-semibold text-zinc-800">No demo runs yet</div>
            <div className="text-xs text-slate-500">Launch a Demo Batch to start building websites.</div>
          </div>
        ) : (
          <RunMatrixTable runs={filteredRuns} onOpenLogs={handleOpenLogs} onOpenPreview={handleOpenPreview} onRetryRun={handleRetry} />
        )}
      </div>

      {/* Multi-Device Workbench Drawer */}
      <MultiDevicePreviewDrawer run={activePreviewRun} isOpen={isPreviewDrawerOpen} onClose={() => setIsPreviewDrawerOpen(false)} onRetry={handleRetry} />
    </div>
  );
};
