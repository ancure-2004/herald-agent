"use client";

import React from "react";
import { apiFetch } from "@/lib/api/client";
import {
  Activity, ArrowUpRight, Check, CheckCircle2, Download, Eye, MessageSquare,
  Pause, PhoneCall, Play, Plus, RefreshCw, Send, Square, Video, Zap,
} from "lucide-react";
import type { useCockpitOverview } from "./useCockpitOverview";

export type OverviewTopRowProps = ReturnType<typeof useCockpitOverview> & { onNavigate: (tab: "attention" | "discovery" | "factory" | "outreach") => void };

export const OverviewTopRow: React.FC<OverviewTopRowProps> = (props) => {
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
    onNavigate,
  } = props;
  return (
    <>
        {/* -------------------------------------------------------------------
            ROW 1, BOX 1: Pipeline Overview (Matte Charcoal Card #1C1D1F, 5 cols)
           ------------------------------------------------------------------- */}
        <div className="lg:col-span-5 bg-[#1C1D1F] text-white rounded-[28px] p-4.5 sm:p-5 shadow-sm flex flex-col justify-between space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight text-white/95">
                Pipeline Overview
              </h2>
              {/* Live Status Pill */}
              <span
                className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                  cockpitState?.is_running
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-white/10 text-white/70 border border-white/10"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    cockpitState?.is_running
                      ? "bg-emerald-400 animate-pulse"
                      : "bg-white/40"
                  }`}
                />
                <span className="truncate max-w-[130px]">
                  {cockpitState?.is_running
                    ? `RUNNING: ${cockpitState.active_task || "Active"}`
                    : "IDLE"}
                </span>
              </span>
            </div>

            {/* Close Unreplied (7+ days) Button */}
            <button
              type="button"
              data-testid="close-unreplied-button"
              onClick={async () => {
                try {
                  const dry = await apiFetch<{ transitioned: number }>(
                    `/api/autopilot/auto-close-unreplied?hustle_id=${activeHustleId}&dry_run=true`,
                    { method: "POST" }
                  );
                  if (
                    !window.confirm(
                      `Close ${dry.transitioned} unreplied lead(s) (7+ days)?`
                    )
                  ) {
                    return;
                  }
                  await apiFetch(
                    `/api/autopilot/auto-close-unreplied?hustle_id=${activeHustleId}`,
                    { method: "POST" }
                  );
                  await handleManualRefresh();
                } catch {
                  // surfaced by apiFetch
                }
              }}
              className="px-2.5 h-7 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white/85 transition-colors cursor-pointer"
            >
              Close unreplied (7+ days)
            </button>

            {/* Real Refresh Button */}
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh telemetry"
            >
              <RefreshCw
                className={`w-3 h-3 ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>
          </div>

          {/* Big Numbers Row with Vertical Divider */}
          <div className="grid grid-cols-2 gap-3 items-center py-0.5">
            {/* Left Big Number */}
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                {totalClinics}
              </span>
              <div className="space-y-0.5">
                <span className="text-[10px] text-white/60 font-medium leading-tight max-w-[90px] block">
                  Active clinics in CRM
                </span>
                {lostLeadsCount > 0 && (
                  <span className="inline-block text-[9px] font-semibold text-rose-300/90">
                    {lostLeadsCount} lost
                  </span>
                )}
              </div>
            </div>

            {/* Right Big Number */}
            <div className="flex items-baseline gap-2.5 pl-3 border-l border-white/15">
              <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                {attentionCount}
              </span>
              <div className="space-y-0.5">
                <span className="text-[10px] text-white/60 font-medium leading-tight block">
                  Need attention now
                </span>
                {dncBlockedCount > 0 && (
                  <span className="inline-block text-[9px] font-semibold text-amber-300/90">
                    {dncBlockedCount} DNC blocked
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Bottom 3 Inner Sub-Cards */}
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            {/* Sub-Card 1: Phone Ready */}
            <button
              type="button"
              onClick={() => onNavigate("discovery")}
              className="bg-[#EBECE8] dark:bg-[#222226] border border-transparent dark:border-zinc-800 text-[#1C1D1F] dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 rounded-2xl p-2.5 flex flex-col items-center justify-between text-center min-h-[82px] shadow-xs transition-colors cursor-pointer group"
            >
              <div className="w-4 h-4 rounded-full border border-[#1C1D1F]/40 dark:border-zinc-600 flex items-center justify-center">
                <span className="w-1 h-1 rounded-full bg-[#1C1D1F] dark:bg-zinc-200" />
              </div>
              <span className="text-lg font-black tracking-tight dark:text-zinc-100">{phoneReadyCount}</span>
              <span className="text-[9px] font-bold text-[#6B7280] dark:text-zinc-400 group-hover:text-[#1C1D1F] dark:group-hover:text-zinc-200">
                Phone Ready →
              </span>
            </button>

            {/* Sub-Card 2: Demos Built */}
            <button
              type="button"
              onClick={() => onNavigate("factory")}
              className="bg-[#EBECE8] dark:bg-[#222226] border border-transparent dark:border-zinc-800 text-[#1C1D1F] dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 rounded-2xl p-2.5 flex flex-col items-center justify-between text-center min-h-[82px] shadow-xs transition-colors cursor-pointer group"
            >
              <div className="w-4 h-4 rounded-full border border-dashed border-[#1C1D1F]/60 dark:border-zinc-500 flex items-center justify-center">
                <span className="w-1 h-1 rounded-full bg-[#1C1D1F] dark:bg-zinc-200" />
              </div>
              <span className="text-lg font-black tracking-tight dark:text-zinc-100">{demosBuiltCount}</span>
              <span className="text-[9px] font-bold text-[#6B7280] dark:text-zinc-400 group-hover:text-[#1C1D1F] dark:group-hover:text-zinc-200">
                Demos Built →
              </span>
            </button>

            {/* Sub-Card 3: Outreach Sent */}
            <button
              type="button"
              onClick={() => onNavigate("outreach")}
              className="bg-[#EBECE8] dark:bg-[#222226] border border-transparent dark:border-zinc-800 text-[#1C1D1F] dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 rounded-2xl p-2.5 flex flex-col items-center justify-between text-center min-h-[82px] shadow-xs transition-colors cursor-pointer group"
            >
              <div className="w-4 h-4 rounded-full border border-[#1C1D1F] dark:border-zinc-500 flex items-center justify-center">
                <Check className="w-2 h-2 text-[#1C1D1F] dark:text-zinc-200 stroke-[3]" />
              </div>
              <span className="text-lg font-black tracking-tight dark:text-zinc-100">{dispatchedCount}</span>
              <span className="text-[9px] font-bold text-[#6B7280] dark:text-zinc-400 group-hover:text-[#1C1D1F] dark:group-hover:text-zinc-200">
                Outreach Sent →
              </span>
            </button>
          </div>
        </div>

        {/* -------------------------------------------------------------------
            ROW 1, BOX 2: 7-Day Activity (Soft Grey Card #EBECE8, 4 cols)
           ------------------------------------------------------------------- */}
        <div className="lg:col-span-4 bg-[#EBECE8] dark:bg-[#18181B] border border-transparent dark:border-zinc-800 text-[#1C1D1F] dark:text-zinc-100 rounded-[28px] p-4.5 sm:p-5 shadow-sm flex flex-col justify-between space-y-3">
          {/* Header */}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-tight text-[#1C1D1F] dark:text-zinc-100">
              7-Day Activity
            </h2>
            <div className="w-7 h-7 rounded-full bg-white/70 dark:bg-zinc-800 flex items-center justify-center text-[#1C1D1F] dark:text-zinc-300">
              <Activity className="w-3 h-3" />
            </div>
          </div>

          {/* Legend Dots */}
          <div className="flex items-center gap-3 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#1C1D1F] dark:bg-zinc-100" />
              <span className="text-[#1C1D1F] dark:text-zinc-100 text-[11px]">Demos / Runs</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#9CA3AF] dark:bg-zinc-400" />
              <span className="text-[#6B7280] dark:text-zinc-400 text-[11px]">Outbound Sent</span>
            </div>
          </div>

          {/* Dynamic SVG Curves */}
          <div className="relative w-full h-[105px] select-none my-0.5">
            <svg
              viewBox="0 0 280 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full overflow-visible"
            >
              {/* Baseline */}
              <line
                x1="10"
                y1="82"
                x2="270"
                y2="82"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="2 2"
                className="text-[#D1D5DB] dark:text-zinc-800"
              />

              {/* Secondary Grey Curve (Outbound Sent) */}
              <path
                d={chartMetrics.sentPath}
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="text-[#9CA3AF] dark:text-zinc-400"
              />

              {/* Primary Dark Curve (Demos / Runs) */}
              <path
                d={chartMetrics.demoPath}
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                className="text-[#1C1D1F] dark:text-zinc-100"
              />

              {/* Active Day Vertical Guideline */}
              <line
                x1={activeMarkerX}
                y1="18"
                x2={activeMarkerX}
                y2="85"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeDasharray="2 2"
                strokeOpacity="0.5"
                className="text-[#1C1D1F] dark:text-zinc-300"
              />

              {/* Active Marker Circles */}
              <circle
                cx={activeMarkerX}
                cy={chartMetrics.demoPoints[activeDayIndex]?.y ?? 50}
                r="3.5"
                fill="currentColor"
                className="text-[#1C1D1F] dark:text-zinc-100"
              />
              <circle
                cx={activeMarkerX}
                cy={chartMetrics.sentPoints[activeDayIndex]?.y ?? 70}
                r="3"
                fill="currentColor"
                className="text-[#9CA3AF] dark:text-zinc-400"
              />
            </svg>

            {/* Floating Dark Pill showing active day's counts */}
            <div
              className="absolute top-0 bg-[#1C1D1F] dark:bg-zinc-800 dark:border dark:border-zinc-700 text-white dark:text-zinc-100 text-[9px] font-black px-2 py-0.5 rounded-full shadow-md pointer-events-none whitespace-nowrap"
              style={{
                left: `${Math.min(75, Math.max(8, (activeMarkerX / 280) * 100 - 15))}%`,
                transform: "translateY(-6px)",
              }}
            >
              Demos: {activeDayStats.demos} · Sent: {activeDayStats.sent}
            </div>
          </div>

          {/* Weekday Pickers: Ending today */}
          <div className="flex items-center justify-between text-xs font-bold text-[#6B7280] dark:text-zinc-400 px-1 pt-0.5 gap-1">
            {weeklyData.map((d, idx) => {
              const isActive = idx === activeDayIndex;
              const isToday = d.label === "Today";
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveDayIndex(idx)}
                  className={`h-7 rounded-full flex items-center justify-center transition-all cursor-pointer text-xs ${
                    isToday ? "px-3 min-w-[54px]" : "w-7 min-w-[28px]"
                  } ${
                    isActive
                      ? "bg-[#1C1D1F] text-white dark:bg-zinc-100 dark:text-zinc-900 font-extrabold shadow-2xs"
                      : "text-[#6B7280] dark:text-zinc-400 hover:text-[#1C1D1F] dark:hover:text-zinc-100 hover:bg-black/5 dark:hover:bg-zinc-800"
                  }`}
                  title={d.date.toDateString()}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

    </>
  );
};
