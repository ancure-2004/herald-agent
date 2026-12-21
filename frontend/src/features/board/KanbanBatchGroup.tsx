"use client";

import React from "react";
import { ChevronDown } from "lucide-react";
import { Lead, Stage } from "@/types";

export const UNBATCHED = "UNBATCHED";

export type BatchableLead = Lead & {
  custom_fields?: Record<string, unknown> | null;
  packages?: unknown[] | null;
};

export type BatchableStage = Stage & {
  is_won?: boolean;
  is_lost?: boolean;
  order?: number;
};

export function getBatchId(lead: Lead): string {
  const raw = (lead as BatchableLead).custom_fields?.batch_id;
  return raw ? String(raw) : UNBATCHED;
}

export function compareBatchIds(a: string, b: string): number {
  if (a === UNBATCHED) return 1;
  if (b === UNBATCHED) return -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function isLeadClosedLost(lead: Lead, allStages?: Stage[]): boolean {
  const l = lead as BatchableLead & {
    status?: string;
    is_archived?: boolean;
    do_not_contact?: boolean;
    stage?: string | null;
    stage_rel?: BatchableStage | null;
  };
  if (l.status === "CLOSED_LOST" || l.status === "LOST") return true;
  if (l.is_archived || l.do_not_contact) return true;
  if (l.stage_rel?.is_lost) return true;
  const stageSlug = (l.stage_rel?.slug ?? l.stage ?? "").toLowerCase();
  if (stageSlug === "lost" || stageSlug === "closed_lost" || stageSlug === "dnc" || stageSlug === "archived") return true;
  if (allStages && l.stage_id) {
    const s = allStages.find((st) => st.id === l.stage_id);
    if (s && ((s as BatchableStage).is_lost || s.slug === "lost" || s.slug === "closed_lost")) return true;
  }
  return false;
}

function hasPackages(lead: Lead): boolean {
  return ((lead as BatchableLead).packages?.length ?? 0) > 0;
}

function isReady(lead: Lead): boolean {
  return hasPackages(lead) || !!lead.facts?.some((f) => f.verified_by_two_sources);
}

interface BatchGroupProps {
  batchId: string;
  batchLeads: Lead[];
  expanded: boolean;
  onToggle: () => void;
  renderLead: (lead: Lead, isNested?: boolean) => React.ReactNode;
}

export function BatchGroup({ batchId, batchLeads, expanded, onToggle, renderLead }: BatchGroupProps) {
  const count = batchLeads.length;
  const isUnbatched = batchId === UNBATCHED;

  const avgFit = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        batchLeads.reduce((sum, l) => sum + Math.min(100, Math.max(0, l.fit_score ?? 0)), 0) / count
      )
    )
  );
  const demosReady = batchLeads.filter(hasPackages).length;
  const readyCount = batchLeads.filter(isReady).length;
  const progressPct = Math.round((readyCount / count) * 100);

  const localityCounts = new Map<string, number>();
  batchLeads.forEach((l) => {
    const loc = l.locality || l.city;
    if (loc) localityCounts.set(loc, (localityCounts.get(loc) ?? 0) + 1);
  });
  const localities = [...localityCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const localitySummary =
    localities.length === 0
      ? "NCR Region"
      : localities.slice(0, 2).join(", ") + (localities.length > 2 ? ` +${localities.length - 2}` : "");

  return (
    <div className="space-y-2.5">
      {/* Redesigned Clean Batch Card Surface */}
      <div
        onClick={onToggle}
        className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#18181B] p-3.5 shadow-xs hover:shadow-md transition-all cursor-pointer select-none space-y-2.5"
      >
        {/* Top Row: Batch Pill + Full Locality + Count Badge */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shrink-0">
              {isUnbatched ? "UNBATCHED" : batchId}
            </span>
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
              {localitySummary}
            </span>
          </div>
          <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#27272A] text-slate-600 dark:text-zinc-400 shrink-0">
            {count} Clinics
          </span>
        </div>

        {/* Middle Row: Clean Inline Summary */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 font-medium">
            <span>{avgFit}% Avg Fit</span>
            <span>{demosReady}/{count} Demos Ready</span>
          </div>

          {/* Sleek 4px Progress Bar */}
          <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-[#27272A] overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Bottom Toggle Trigger */}
        <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-[#27272A]/80">
          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors flex items-center gap-1">
            <span>{expanded ? "Collapse Batch" : `Inspect ${count} Leads`}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </span>
        </div>
      </div>

      {/* Expanded: Individual Cleanly Stacked Child Cards without cramped nested borders */}
      {expanded && (
        <div className="space-y-2.5 pl-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
          {batchLeads.map((lead) => renderLead(lead, true))}
        </div>
      )}
    </div>
  );
}
