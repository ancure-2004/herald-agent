"use client";

import React from "react";
import { Layers, Search } from "lucide-react";
import { BatchClinic, QueueFilter, QUEUE_FILTERS } from "./outreachHubHelpers";

interface OutreachHubQueuePanelProps {
  queueTitle: string;
  filteredClinics: BatchClinic[];
  totalBatchClinics: number;
  queueSearch: string;
  setQueueSearch: (v: string) => void;
  queueFilter: QueueFilter;
  setQueueFilter: (f: QueueFilter) => void;
  hubMode: "outreach" | "followup";
  selectedClinicId: number | null;
  setSelectedClinicId: (id: number) => void;
}

export const OutreachHubQueuePanel: React.FC<OutreachHubQueuePanelProps> = ({
  queueTitle,
  filteredClinics,
  totalBatchClinics,
  queueSearch,
  setQueueSearch,
  queueFilter,
  setQueueFilter,
  hubMode,
  selectedClinicId,
  setSelectedClinicId,
}) => (
  <div className="lg:col-span-3 p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] shadow-xs space-y-3.5">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 min-w-0">
        <Layers className="w-4 h-4 text-zinc-500 shrink-0" />
        <span className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-wider truncate">
          {queueTitle}
        </span>
      </div>
      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-bold shrink-0">
        {filteredClinics.length} / {totalBatchClinics}
      </span>
    </div>

    <div className="relative">
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
      <input
        value={queueSearch}
        onChange={(e) => setQueueSearch(e.target.value)}
        placeholder="Search clinic, doctor, phone..."
        className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-zinc-500"
      />
    </div>

    <div className="flex gap-1.5">
      {QUEUE_FILTERS.map((f) => (
        <button
          key={f.key}
          type="button"
          onClick={() => setQueueFilter(f.key)}
          className={`flex-1 py-1 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer ${
            queueFilter === f.key
              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 border-zinc-900 dark:border-white shadow-2xs"
              : "bg-slate-50 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/[0.06] hover:text-zinc-900 dark:hover:text-white"
          }`}
        >
          {f.label}
        </button>
      ))}
    </div>

    <div className="max-h-[600px] overflow-y-auto space-y-2 pr-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      {filteredClinics.length === 0 && (
        <div className="text-xs text-slate-400 text-center py-10">
          {hubMode === "followup" ? "No follow-ups pending or upcoming." : "No clinics match this filter."}
        </div>
      )}
      {filteredClinics.map((c) => {
        const isActive = c.id === selectedClinicId;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedClinicId(c.id)}
            className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
              isActive
                ? "bg-slate-50/90 dark:bg-zinc-800/80 border-2 border-zinc-900 dark:border-white shadow-2xs"
                : "bg-white dark:bg-zinc-900 hover:bg-slate-50/60 dark:hover:bg-zinc-800/40 border border-slate-200/80 dark:border-zinc-800"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${c.is_sent ? "bg-emerald-500" : "bg-amber-400"}`} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.name}</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                    {c.doctor}
                    {c.locality ? ` · ${c.locality}` : ""}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {c.has_video && (
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/30">
                  MP4 ✓
                </span>
              )}
              {c.has_custom_edits && (
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                  Edited
                </span>
              )}
              <span
                className={`ml-auto text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                  c.is_sent
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30 font-semibold"
                    : "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400 font-medium"
                }`}
              >
                {c.is_sent ? "SENT ✓" : "QUEUED"}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  </div>
);
