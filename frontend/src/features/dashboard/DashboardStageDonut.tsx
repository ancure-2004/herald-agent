"use client";

import React from "react";
import { ArrowRight, Layers } from "lucide-react";
import { CRMTab } from "@/context/CRMContext";

export interface StageStatItem {
  label: string;
  count: number;
  pct: number;
  color: string;
  strokeClass: string;
  dotClass: string;
}

interface DashboardStageDonutProps {
  totalClinics: number;
  stageStats: StageStatItem[];
  setActiveTab: (tab: CRMTab) => void;
}

export function DashboardStageDonut({
  totalClinics,
  stageStats,
  setActiveTab,
}: DashboardStageDonutProps) {
  const donutR = 58;
  const donutCircumference = 2 * Math.PI * donutR;

  return (
    <div className="lg:col-span-4 p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs flex flex-col justify-between space-y-2 h-[226px] sm:h-[242px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-slate-700 dark:text-zinc-300" />
            <h2 className="text-xs font-bold text-[#111827] dark:text-white">
              Clinics by Stage
            </h2>
          </div>
          <p className="text-[10px] text-slate-400 dark:text-zinc-500">
            Overview of dental clinics across pipeline stages.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab("board")}
          className="text-[10px] font-semibold text-slate-600 dark:text-zinc-300 hover:text-[#111827] dark:hover:text-white hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
        >
          <span>View full board</span>
          <ArrowRight className="w-2.5 h-2.5" />
        </button>
      </div>

      {/* Visual: Donut + Right Legend */}
      <div className="flex items-center justify-between gap-4 my-auto py-1">
        <div className="relative w-36 h-36 sm:w-40 sm:h-40 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
            <circle
              cx={70}
              cy={70}
              r={donutR}
              fill="none"
              stroke="currentColor"
              strokeWidth={9}
              className="text-slate-100 dark:text-zinc-800"
            />
            {(() => {
              let accumulated = 0;
              return stageStats.map((st, i) => {
                const strokeLen = (st.pct / 100) * donutCircumference;
                accumulated += strokeLen;
                return (
                  <circle
                    key={i}
                    cx={70}
                    cy={70}
                    r={donutR}
                    fill="none"
                    strokeWidth={9}
                    strokeDasharray={`${strokeLen} ${donutCircumference}`}
                    strokeDashoffset={-accumulated + strokeLen}
                    strokeLinecap="butt"
                    className={`transition-all duration-500 ${st.strokeClass}`}
                  />
                );
              });
            })()}
          </svg>

          {/* Center Donut Label */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
            <span className="text-2xl font-black text-[#111827] dark:text-white font-mono leading-none">
              {totalClinics}
            </span>
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-1">
              Clinics
            </span>
          </div>
        </div>

        {/* Right Legend Breakdown */}
        <div className="space-y-1.5 flex-1 min-w-0">
          {stageStats.map((st, i) => (
            <div key={i} className="flex items-center justify-between text-[10px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dotClass}`}
                />
                <span className="text-slate-600 dark:text-zinc-300 font-medium truncate">
                  {st.label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                <span className="font-bold text-slate-900 dark:text-white">{st.count}</span>
                <span className="text-slate-400 w-6 text-right text-[9px]">{st.pct}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
