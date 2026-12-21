"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import { RefreshCw, RotateCw, Send, Square } from "lucide-react";

interface BatchOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface OutreachHubLauncherBarProps {
  dryRunMode: boolean;
  hubMode: "outreach" | "followup";
  setHubMode: (m: "outreach" | "followup") => void;
  handleSwitchToFollowup: () => void;
  effectiveBatchId?: string;
  sentCount: number;
  totalCount: number;
  isOutreachRunning: boolean;
  handleStopAutomation: () => void;
  selectedBatchId: string | null;
  setSelectedBatchId: (id: string | null) => void;
  batchLoading: boolean;
  displayedBatchOptions: BatchOption[];
  onReload: () => void;
  rebalancing: boolean;
  handleRebalance: () => void;
}

export const OutreachHubLauncherBar: React.FC<OutreachHubLauncherBarProps> = ({
  dryRunMode,
  hubMode,
  setHubMode,
  handleSwitchToFollowup,
  effectiveBatchId,
  sentCount,
  totalCount,
  isOutreachRunning,
  handleStopAutomation,
  selectedBatchId,
  setSelectedBatchId,
  batchLoading,
  displayedBatchOptions,
  onReload,
  rebalancing,
  handleRebalance,
}) => (
  <div className="flex items-center justify-between gap-3 flex-wrap">
    <div className="flex flex-wrap items-center gap-2.5">
      <div
        className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border shadow-xs ${
          dryRunMode
            ? "bg-white dark:bg-[#18181B] text-amber-700 dark:text-amber-300 border-slate-200/90 dark:border-[#27272A]"
            : "bg-white dark:bg-[#18181B] text-rose-700 dark:text-rose-300 border-slate-200/90 dark:border-[#27272A] font-bold"
        }`}
        title="Outreach Safety Mode is configured in Settings > Quotas & Safety Caps"
      >
        <span className={`w-1.5 h-1.5 rounded-full ${dryRunMode ? "bg-amber-500" : "bg-rose-500 animate-pulse"}`} />
        <span>{dryRunMode ? "Mode: DRY-RUN (Safe)" : "Mode: LIVE SEND"}</span>
      </div>

      <div className="bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-xl inline-flex items-center gap-0.5 border border-slate-200/80 dark:border-zinc-700 shadow-xs">
        <button
          type="button"
          onClick={() => setHubMode("outreach")}
          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            hubMode === "outreach"
              ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs"
              : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          }`}
        >
          <Send className="w-3 h-3 text-emerald-500" />
          <span>Outreach</span>
        </button>
        <button
          type="button"
          onClick={handleSwitchToFollowup}
          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            hubMode === "followup"
              ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs"
              : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          }`}
        >
          <RotateCw className="w-3 h-3 text-blue-500" />
          <span>Follow-Up</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-zinc-400 bg-white dark:bg-[#18181B] px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-[#27272A] shadow-xs">
        <span className="text-slate-400 dark:text-zinc-500">Batch:</span>
        <span className="font-bold text-zinc-900 dark:text-white">{effectiveBatchId ?? "BATCH-01"}</span>
        <span className="text-slate-300 dark:text-slate-600">·</span>
        <span className="text-slate-400 dark:text-zinc-500">Sent:</span>
        <span className="font-bold text-emerald-600 dark:text-emerald-400">
          {sentCount} / {totalCount}
        </span>
      </div>

      {isOutreachRunning && (
        <div className="flex items-center gap-1.5 bg-white dark:bg-[#18181B] px-2.5 py-1 rounded-xl border border-emerald-300/80 dark:border-emerald-500/30 shadow-xs">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold animate-pulse">
            Automation Running
          </span>
          <button
            type="button"
            onClick={() => handleStopAutomation()}
            className="px-2 py-0.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer flex items-center gap-1"
          >
            <Square className="w-2.5 h-2.5" />
            <span>Stop</span>
          </button>
        </div>
      )}
    </div>

    <div className="flex items-center gap-2">
      <Select
        value={selectedBatchId ?? ""}
        onChange={(val) => setSelectedBatchId(val || null)}
        disabled={batchLoading || !displayedBatchOptions.length}
        options={
          displayedBatchOptions.length
            ? displayedBatchOptions
            : [{ value: "", label: batchLoading ? "Loading..." : "No batches", disabled: true }]
        }
        className="min-w-[190px]"
        triggerClassName="!py-1.5 !px-3 font-mono font-medium"
      />

      <button
        type="button"
        onClick={onReload}
        disabled={batchLoading}
        title="Reload Batch Data"
        className="p-1.5 rounded-xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-[#27272A] text-slate-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-all cursor-pointer disabled:opacity-50 shadow-xs"
      >
        <RotateCw className={`w-3.5 h-3.5 ${batchLoading ? "animate-spin" : ""}`} />
      </button>

      <button
        type="button"
        onClick={handleRebalance}
        disabled={rebalancing}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-[#27272A] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${rebalancing ? "animate-spin" : ""}`} />
        <span>{rebalancing ? "Re-batching..." : "Re-Batch Stock"}</span>
      </button>
    </div>
  </div>
);
