"use client";

import React from "react";
import {
  Activity, ArrowUpRight, Check, CheckCircle2, Download, Eye, MessageSquare,
  Pause, PhoneCall, Play, Plus, RefreshCw, Send, Square, Video, Zap,
} from "lucide-react";
import type { useCockpitOverview } from "./useCockpitOverview";

export type OverviewReadinessCardProps = ReturnType<typeof useCockpitOverview>;

export const OverviewReadinessCard: React.FC<OverviewReadinessCardProps> = (props) => {
  const {
    leads, runs, activeHustleId, activeHustle, globalAutomationEnabled,
    setSelectedLeadId, notify,
    attentionData, cockpitState, isRefreshing, activeDayIndex, setActiveDayIndex,
    engineActionLoading, tasks, newTaskInput, setNewTaskInput,
    handleToggleTask, handleAddTask, tasksDoneCount, fetchTelemetry, handleManualRefresh,
    activeLeads, lostLeadsCount, totalClinics, phoneReadyCount, demosBuiltCount,
    dispatchedCount, dncBlockedCount, unrepliedCount, followupCount, attentionCount,
    weeklyData, chartMetrics, activeDayStats, activeMarkerX,
    phonePct, demoPct, outreachPct, overallReadinessPct, priorityQueue,
    handleExportTelemetry, isDiscoveryRunning, isFactoryRunning, isOutreachRunning,
    handleStopEngine, handleStartDiscovery, handleStartFactory, handleStartOutreach,

  } = props;
  return (
    <>
        {/* -------------------------------------------------------------------
            ROW 1, BOX 3: Pipeline Coverage (Pure White Card #FFFFFF, 3 cols) - LARGER 144px GAUGE
           ------------------------------------------------------------------- */}
        <div className="lg:col-span-3 bg-white dark:bg-zinc-900 text-[#1C1D1F] dark:text-white rounded-[28px] p-4.5 sm:p-5 shadow-sm border border-[#EBECE8] dark:border-zinc-800 flex flex-col justify-between space-y-3">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#1C1D1F] dark:text-white">
                Pipeline Coverage
              </h2>
              <p className="text-[10px] text-[#6B7280] dark:text-zinc-400 font-medium">
                {totalClinics} active clinics indexed
              </p>
            </div>
            <div className="w-7 h-7 rounded-full bg-[#F7F7F5] dark:bg-zinc-800 flex items-center justify-center text-[#1C1D1F] dark:text-zinc-200">
              <Zap className="w-3 h-3" />
            </div>
          </div>

          {/* Middle: Real Percentages Legend + Concentric Multi-Ring Gauge (w-36 h-36) */}
          <div className="flex items-center justify-between gap-2 py-0.5">
            {/* Left Legend with live percentages */}
            <div className="space-y-1.5 text-xs font-bold">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#1C1D1F] dark:bg-zinc-200" />
                <span className="text-[#1C1D1F] dark:text-zinc-200 text-[11px]">{phonePct}% Phone</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#6B7280] dark:bg-zinc-400" />
                <span className="text-[#6B7280] dark:text-zinc-300 text-[11px]">{demoPct}% Demo</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D1D5DB] dark:bg-zinc-600" />
                <span className="text-[#9CA3AF] dark:text-zinc-400 text-[11px]">{outreachPct}% Outreach</span>
              </div>
            </div>

            {/* Concentric 3-Ring SVG Gauge - Enlarged to w-36 h-36 */}
            <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                {/* Outer Ring: Phone Verified */}
                <circle cx="50" cy="50" r="42" stroke="currentColor" strokeWidth="6" fill="none" className="text-[#F3F4F0] dark:text-zinc-800" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  stroke="currentColor"
                  strokeWidth="6"
                  strokeDasharray="264"
                  strokeDashoffset={264 - (phonePct / 100) * 264}
                  strokeLinecap="round"
                  fill="none"
                  className="text-[#1C1D1F] dark:text-zinc-100"
                />

                {/* Middle Ring: Demo Built */}
                <circle cx="50" cy="50" r="32" stroke="currentColor" strokeWidth="5.5" fill="none" className="text-[#F3F4F0] dark:text-zinc-800" />
                <circle
                  cx="50"
                  cy="50"
                  r="32"
                  stroke="currentColor"
                  strokeWidth="5.5"
                  strokeDasharray="201"
                  strokeDashoffset={201 - (demoPct / 100) * 201}
                  strokeLinecap="round"
                  fill="none"
                  className="text-[#6B7280] dark:text-zinc-400"
                />

                {/* Inner Ring: Outreach Contacted */}
                <circle cx="50" cy="50" r="23" stroke="currentColor" strokeWidth="5" fill="none" className="text-[#F3F4F0] dark:text-zinc-800" />
                <circle
                  cx="50"
                  cy="50"
                  r="23"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeDasharray="144"
                  strokeDashoffset={144 - (outreachPct / 100) * 144}
                  strokeLinecap="round"
                  fill="none"
                  className="text-[#D1D5DB] dark:text-zinc-600"
                />
              </svg>

              {/* Center Readiness Percentage */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-base font-black text-[#1C1D1F] dark:text-zinc-100 tracking-tight">
                  {overallReadinessPct}%
                </span>
                <span className="text-[8px] font-bold text-[#8E8F94] dark:text-zinc-400 uppercase tracking-wider">
                  Readiness
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Action Row: Real Export JSON & Sync */}
          <div className="flex items-center gap-2 pt-1 border-t border-[#F3F4F0] dark:border-zinc-800">
            <button
              type="button"
              onClick={handleManualRefresh}
              className="w-8 h-8 rounded-full bg-[#1C1D1F] dark:bg-zinc-800 text-white flex items-center justify-center hover:bg-black dark:hover:bg-zinc-700 transition-colors cursor-pointer shrink-0 shadow-xs"
              title="Sync Telemetry"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={handleExportTelemetry}
              className="flex-1 py-1.5 px-3 rounded-full bg-[#EBECE8] dark:bg-zinc-800 hover:bg-[#E2E3DF] dark:hover:bg-zinc-700 text-[#1C1D1F] dark:text-zinc-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Export JSON</span>
              <Download className="w-3 h-3" />
            </button>
          </div>
        </div>
    </>
  );
};
