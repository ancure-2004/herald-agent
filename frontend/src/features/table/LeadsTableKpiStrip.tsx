"use client";

import React from "react";
import { Send, Trophy, Users, XCircle } from "lucide-react";
import { formatMonth } from "./leadsTableHelpers";

interface LeadsTableKpiStripProps {
  totalSent: number;
  totalInTable: number;
  totalLost: number;
  totalWon: number;
  totalInDatabase: number;
  monthFilter: string;
}

export function LeadsTableKpiStrip({
  totalSent,
  totalInTable,
  totalLost,
  totalWon,
  totalInDatabase,
  monthFilter,
}: LeadsTableKpiStripProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div className="p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Total Leads Sent
          </span>
          <Send className="w-4 h-4 text-slate-400" />
        </div>
        <div className="text-2xl font-bold text-zinc-900 dark:text-white tracking-tight tabular-nums mt-2">
          {totalSent}
        </div>
        <div className="text-[11px] text-slate-400 dark:text-zinc-500 font-medium flex items-center gap-1.5 mt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>
            {totalInTable > 0
              ? `${Math.round((totalSent / totalInTable) * 100)}% outreach rate`
              : "0% outreach rate"}
          </span>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Total Leads in Table
          </span>
          <Users className="w-4 h-4 text-slate-400" />
        </div>
        <div className="text-2xl font-bold text-zinc-900 dark:text-white tracking-tight tabular-nums mt-2">
          {totalInTable}
        </div>
        <div className="text-[11px] text-slate-400 dark:text-zinc-500 font-medium flex items-center gap-1.5 mt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
          <span>
            {monthFilter
              ? `Month: ${formatMonth(monthFilter + "-01")}`
              : `${totalInDatabase} in database`}
          </span>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Total Lost Leads
          </span>
          <XCircle className="w-4 h-4 text-slate-400" />
        </div>
        <div className="text-2xl font-bold text-zinc-900 dark:text-white tracking-tight tabular-nums mt-2">
          {totalLost}
        </div>
        <div className="text-[11px] text-slate-400 dark:text-zinc-500 font-medium flex items-center gap-1.5 mt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
          <span>Lost, DNC or archived</span>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Total Won Leads
          </span>
          <Trophy className="w-4 h-4 text-slate-400" />
        </div>
        <div className="text-2xl font-bold text-zinc-900 dark:text-white tracking-tight tabular-nums mt-2">
          {totalWon}
        </div>
        <div className="text-[11px] text-slate-400 dark:text-zinc-500 font-medium flex items-center gap-1.5 mt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>Closed-won clients</span>
        </div>
      </div>
    </div>
  );
}
