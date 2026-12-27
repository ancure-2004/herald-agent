"use client";

import React from "react";
import { Building2, Clock, Send, Video } from "lucide-react";
import { computeKpiDelta, type KpiDelta } from "./kpiDeltas";

function DeltaBadge({ delta }: { delta: KpiDelta }) {
  const colorClass =
    delta.direction === "down"
      ? "text-rose-600 dark:text-rose-400"
      : delta.direction === "flat"
        ? "text-slate-400 dark:text-zinc-500"
        : "text-emerald-600 dark:text-emerald-400";

  return (
    <span className={`flex items-center gap-1 text-[9px] font-semibold ${colorClass}`}>
      <span>{delta.label}</span>
      <span className="text-slate-400 dark:text-zinc-500 font-normal">vs last 30d</span>
    </span>
  );
}

function BarcodeMeter({ percentage, totalBars = 9 }: { percentage: number; totalBars?: number }) {
  const filledBars = Math.max(1, Math.min(totalBars, Math.round((percentage / 100) * totalBars)));
  return (
    <div className="flex items-center gap-[2px] select-none shrink-0" title={`${percentage}% filled`}>
      {Array.from({ length: totalBars }).map((_, i) => {
        const isFilled = i < filledBars;
        return (
          <span
            key={i}
            className={`w-[2px] h-2.5 rounded-full transition-colors ${
              isFilled ? "bg-[#111827] dark:bg-white" : "bg-slate-200 dark:bg-[#27272A]"
            }`}
          />
        );
      })}
    </div>
  );
}

interface DashboardKpiRowProps {
  totalClinics: number;
  totalLostCount: number;
  walkthroughsReady: number;
  inOutreach: number;
  needsFollowUp: number;
  totalPct: number;
  walkthroughsPct: number;
  outreachPct: number;
  followUpPct: number;
  totalDelta?: KpiDelta;
  walkthroughsDelta?: KpiDelta;
  outreachDelta?: KpiDelta;
  followUpDelta?: KpiDelta;
}

export function DashboardKpiRow({
  totalClinics,
  totalLostCount,
  walkthroughsReady,
  inOutreach,
  needsFollowUp,
  totalPct,
  walkthroughsPct,
  outreachPct,
  followUpPct,
  totalDelta = computeKpiDelta(0, 0),
  walkthroughsDelta = computeKpiDelta(0, 0),
  outreachDelta = computeKpiDelta(0, 0),
  followUpDelta = computeKpiDelta(0, 0),
}: DashboardKpiRowProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
      {/* KPI 1: Total Clinics */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs flex flex-col justify-between space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
          <span className="font-medium text-[10px]">Total Clinics</span>
          <div className="w-4.5 h-4.5 rounded-md bg-slate-100 dark:bg-[#27272A] flex items-center justify-center text-slate-700 dark:text-zinc-300">
            <Building2 className="w-2.5 h-2.5" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-xl sm:text-2xl font-black text-[#111827] dark:text-white font-mono tracking-tight leading-none">
            {totalClinics}
          </span>
          {totalLostCount > 0 && (
            <span className="text-[10px] font-semibold text-rose-500 dark:text-rose-400">
              ({totalLostCount} lost)
            </span>
          )}
        </div>
        <div className="flex items-center justify-between pt-0.5 text-xs">
          <DeltaBadge delta={totalDelta} />
          <BarcodeMeter percentage={totalPct} />
        </div>
      </div>

      {/* KPI 2: Walkthroughs Ready */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs flex flex-col justify-between space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
          <span className="font-medium text-[10px]">Walkthroughs Ready</span>
          <div className="w-4.5 h-4.5 rounded-md bg-slate-100 dark:bg-[#27272A] flex items-center justify-center text-slate-700 dark:text-zinc-300">
            <Video className="w-2.5 h-2.5" />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-black text-[#111827] dark:text-white font-mono tracking-tight leading-none">
          {walkthroughsReady}
        </div>
        <div className="flex items-center justify-between pt-0.5 text-xs">
          <DeltaBadge delta={walkthroughsDelta} />
          <BarcodeMeter percentage={walkthroughsPct} />
        </div>
      </div>

      {/* KPI 3: In Outreach */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs flex flex-col justify-between space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
          <span className="font-medium text-[10px]">In Outreach</span>
          <div className="w-4.5 h-4.5 rounded-md bg-slate-100 dark:bg-[#27272A] flex items-center justify-center text-slate-700 dark:text-zinc-300">
            <Send className="w-2.5 h-2.5" />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-black text-[#111827] dark:text-white font-mono tracking-tight leading-none">
          {inOutreach}
        </div>
        <div className="flex items-center justify-between pt-0.5 text-xs">
          <DeltaBadge delta={outreachDelta} />
          <BarcodeMeter percentage={outreachPct} />
        </div>
      </div>

      {/* KPI 4: Needs Follow-Up */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs flex flex-col justify-between space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
          <span className="font-medium text-[10px]">Needs Follow-Up</span>
          <div className="w-4.5 h-4.5 rounded-md bg-slate-100 dark:bg-[#27272A] flex items-center justify-center text-slate-700 dark:text-zinc-300">
            <Clock className="w-2.5 h-2.5" />
          </div>
        </div>
        <div className="text-xl sm:text-2xl font-black text-[#111827] dark:text-white font-mono tracking-tight leading-none">
          {needsFollowUp}
        </div>
        <div className="flex items-center justify-between pt-0.5 text-xs">
          <DeltaBadge delta={followUpDelta} />
          <BarcodeMeter percentage={followUpPct} />
        </div>
      </div>
    </div>
  );
}
