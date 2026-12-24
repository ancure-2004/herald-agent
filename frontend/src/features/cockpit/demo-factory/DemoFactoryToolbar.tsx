"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import { DemoRun, RunStatus } from "../types";
import { DemoKpiMetrics } from "./demoFactoryMappers";
import {
  CheckCircle2,
  AlertTriangle,
  Plus,
  Square,
  RefreshCw,
  ChevronDown,
  Video,
  Globe,
} from "lucide-react";

export interface BatchInfo {
  batch_id: string;
  total: number;
  ready_unsent: number;
  sent: number;
  is_all_lost?: boolean;
  lost_count?: number;
  stage_counts: Record<string, number>;
}

export interface BatchMeta {
  batch_size: number;
  batches: BatchInfo[];
  active_batch_id: string;
}

interface DemoFactoryKpiCardsProps {
  kpiMetrics: DemoKpiMetrics;
  passRateNum: number;
}

export const DemoFactoryKpiCards: React.FC<DemoFactoryKpiCardsProps> = ({
  kpiMetrics,
  passRateNum,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-4 shadow-xs flex flex-col justify-between">
      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-medium">
        Total Generated
      </div>
      <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white tabular-nums mt-1">
        {kpiMetrics.totalGenerated}
      </div>
      <div className="text-xs text-slate-500 dark:text-zinc-400 font-mono mt-1">Delhi NCR Clinics</div>
    </div>

    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-4 shadow-xs flex flex-col justify-between">
      <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]" />
        Live &amp; Verified
      </div>
      <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white tabular-nums mt-1">
        {kpiMetrics.liveReady}
      </div>
      <div className="text-xs text-slate-500 dark:text-zinc-400 font-mono mt-1">Zero Dead Links</div>
    </div>

    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-4 shadow-xs flex flex-col justify-between">
      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-medium">
        Active / Queued
      </div>
      <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white tabular-nums mt-1">
        {kpiMetrics.activeBuilds + kpiMetrics.queuedRuns}
      </div>
      <div className="text-xs text-slate-500 dark:text-zinc-400 font-mono mt-1">
        {kpiMetrics.activeBuilds} building · {kpiMetrics.queuedRuns} queued
      </div>
    </div>

    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-4 shadow-xs flex flex-col justify-between">
      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-medium">
        Quality Pass Rate
      </div>
      <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white tabular-nums mt-1">
        {kpiMetrics.passRate}
      </div>
      <div className="w-full bg-slate-100 dark:bg-zinc-800 rounded-full h-1.5 mt-2 overflow-hidden">
        <div
          className="bg-emerald-500 h-full rounded-full transition-all duration-500"
          style={{ width: `${passRateNum}%` }}
        />
      </div>
    </div>
  </div>
);

interface DemoFactoryToolbarProps {
  runs: DemoRun[];
  filter: RunStatus | "ALL";
  setFilter: (f: RunStatus | "ALL") => void;
  batchScopedCount: number;
  queuedRunsCount: number;
  buildingRunsCount: number;
  readyRunsCount: number;
  failedRunsCount: number;
  selectedBatchId: string;
  setSelectedBatchId: (id: string) => void;
  batchLoading: boolean;
  batchMeta: BatchMeta | null;
  rebalancing: boolean;
  handleRebalance: () => void;
  isActionsMenuOpen: boolean;
  setIsActionsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isRetryingRecordings: boolean;
  isBuildRunning: boolean;
  isVerifyingLinks: boolean;
  handleRetryRecordings: () => void;
  handleVerifyAllLinks: () => void;
  isActionActive: boolean;
  activeActionLabel: string;
  handleStopBatch: () => void;
  handleLaunchBatch: () => void;
}

export const DemoFactoryToolbar: React.FC<DemoFactoryToolbarProps> = ({
  runs,
  filter,
  setFilter,
  batchScopedCount,
  queuedRunsCount,
  buildingRunsCount,
  readyRunsCount,
  failedRunsCount,
  selectedBatchId,
  setSelectedBatchId,
  batchLoading,
  batchMeta,
  rebalancing,
  handleRebalance,
  isActionsMenuOpen,
  setIsActionsMenuOpen,
  isRetryingRecordings,
  isBuildRunning,
  isVerifyingLinks,
  handleRetryRecordings,
  handleVerifyAllLinks,
  isActionActive,
  activeActionLabel,
  handleStopBatch,
  handleLaunchBatch,
}) => (
  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 mt-8 mb-6">
    <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 p-1 rounded-xl text-xs shadow-xs">
      <button
        type="button"
        onClick={() => setFilter("ALL")}
        className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
          filter === "ALL"
            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-xs"
            : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        }`}
      >
        All Runs ({batchScopedCount})
      </button>

      <button
        type="button"
        onClick={() => setFilter("QUEUED")}
        className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
          filter === "QUEUED"
            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-xs"
            : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>Queued ({queuedRunsCount})</span>
      </button>

      <button
        type="button"
        onClick={() => setFilter("BUILDING")}
        className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
          filter === "BUILDING"
            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-xs"
            : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
        <span>Building ({buildingRunsCount})</span>
      </button>

      <button
        type="button"
        onClick={() => setFilter("READY")}
        className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
          filter === "READY"
            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-xs"
            : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        }`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
        <span>Ready ({readyRunsCount})</span>
      </button>

      <button
        type="button"
        onClick={() => setFilter("FAILED")}
        className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
          filter === "FAILED"
            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-xs"
            : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        }`}
      >
        <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
        <span>Failed ({failedRunsCount})</span>
      </button>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={selectedBatchId}
        onChange={(val) => setSelectedBatchId(val)}
        disabled={batchLoading}
        options={[
          { value: "ALL", label: `All Batches (${runs.length} runs)` },
          ...(batchMeta?.batches
            ?.filter((b) => {
              if (b.is_all_lost) return false;
              if (b.total > 0 && b.lost_count !== undefined && b.lost_count === b.total) return false;
              const lostInStage = (b.stage_counts?.lost ?? 0) + (b.stage_counts?.closed_lost ?? 0);
              if (b.total > 0 && lostInStage === b.total) return false;
              return true;
            })
            ?.map((b) => {
              const batchRuns = runs.filter((r) => r.batchId === b.batch_id);
              const queuedCount = batchRuns.filter((r) => r.status === "QUEUED").length || (b.stage_counts?.staged ?? 0);
              const builtCount = batchRuns.filter((r) => r.status !== "QUEUED").length;
              return {
                value: b.batch_id,
                label: `${b.batch_id} (${queuedCount} queued · ${builtCount} built)`,
              };
            }) || []),
        ]}
        className="min-w-[190px]"
        triggerClassName="!py-1.5 !px-3 font-mono font-medium"
      />

      <button
        type="button"
        onClick={handleRebalance}
        disabled={rebalancing}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 border border-slate-200/80 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-all cursor-pointer disabled:opacity-50"
        title="Re-batch staged leads cleanly"
      >
        <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${rebalancing ? "animate-spin" : ""}`} />
        <span>{rebalancing ? "Re-batching..." : "Re-Batch"}</span>
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => setIsActionsMenuOpen((prev) => !prev)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-xs font-medium text-zinc-800 transition-all cursor-pointer shadow-xs"
          title="Demo Factory actions"
        >
          <span>Actions</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {isActionsMenuOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setIsActionsMenuOpen(false)} />
            <div className="absolute right-0 mt-1 w-56 bg-white border border-slate-200/80 rounded-xl shadow-lg z-30 py-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsActionsMenuOpen(false);
                  handleRetryRecordings();
                }}
                disabled={isRetryingRecordings || isBuildRunning}
                className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-zinc-800 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Video className="w-4 h-4 text-amber-500 shrink-0" />
                <div>
                  <div className="font-medium">Retry Failed/Pending Videos</div>
                  <div className="text-[10px] text-slate-500">Re-record walkthroughs</div>
                </div>
              </button>
              <div className="h-px bg-slate-100 my-1" />
              <button
                type="button"
                onClick={() => {
                  setIsActionsMenuOpen(false);
                  handleVerifyAllLinks();
                }}
                disabled={isVerifyingLinks}
                className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-zinc-800 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Globe className="w-4 h-4 text-indigo-500 shrink-0" />
                <div>
                  <div className="font-medium">Test All Live Links</div>
                  <div className="text-[10px] text-slate-500">Live HTTP 200 health check</div>
                </div>
              </button>
            </div>
          </>
        )}
      </div>

      {isActionActive && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <span>{activeActionLabel}</span>
        </div>
      )}

      {isActionActive ? (
        <button
          type="button"
          onClick={handleStopBatch}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-colors cursor-pointer active:scale-95"
        >
          <Square className="w-3.5 h-3.5 fill-white" />
          <span>Stop Action</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleLaunchBatch}
          disabled={isActionActive}
          className="bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 text-white rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            Launch Demo Batch (
            {selectedBatchId && selectedBatchId !== "ALL"
              ? selectedBatchId
              : `Batch Size: ${batchMeta?.batch_size || 25}`}
            )
          </span>
        </button>
      )}
    </div>
  </div>
);
