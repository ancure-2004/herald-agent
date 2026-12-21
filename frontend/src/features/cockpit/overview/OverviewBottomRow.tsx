"use client";

import React from "react";
import {
  Activity, ArrowUpRight, Check, CheckCircle2, Download, Eye, MessageSquare,
  Pause, PhoneCall, Play, Plus, RefreshCw, Send, Square, Video, Zap,
} from "lucide-react";
import type { useCockpitOverview } from "./useCockpitOverview";

export type OverviewBottomRowProps = ReturnType<typeof useCockpitOverview> & { onNavigate: (tab: "attention" | "discovery" | "factory" | "outreach") => void };

export const OverviewBottomRow: React.FC<OverviewBottomRowProps> = (props) => {
  const {
    leads, runs, activeHustleId, activeHustle, globalAutomationEnabled,
    latestPipelineStep, bufferHealthPct,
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
      {/* =========================================================================
          ROW 3: Core Cockpit Engines with Real-Time Progress & Start/Stop Controls
         ========================================================================= */}
      <div className="space-y-2 pt-0.5">
        {/* Header: Title + Live Step indicator */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold tracking-tight text-[#1C1D1F] dark:text-zinc-300">
              Core Cockpit Engines
            </h2>
            {latestPipelineStep && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[9px] font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  {latestPipelineStep.step_name}: {latestPipelineStep.status}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* 3 Matte Charcoal Engine Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
          {/* Engine Card 1: Discovery Engine */}
          <div
            onClick={() => onNavigate("discovery")}
            className="bg-[#1C1D1F] text-white rounded-[28px] p-4.5 sm:p-5 shadow-sm flex flex-col justify-between space-y-3 hover:scale-[1.01] transition-transform cursor-pointer group relative"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold tracking-tight text-white group-hover:text-emerald-400 transition-colors">
                  Discovery Engine
                </h3>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isDiscoveryRunning ? "bg-emerald-400 animate-pulse" : "bg-emerald-500"
                    }`}
                  />
                  <span className="text-[11px] text-white/70 font-medium">
                    {isDiscoveryRunning ? "Scouting leads..." : "Ready"}
                  </span>
                </div>
              </div>

              {/* Progress Ring / Action Button */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full border-2 border-emerald-500/80 flex items-center justify-center text-[9px] font-black text-white">
                  {phonePct}%
                </div>

                {isDiscoveryRunning ? (
                  <button
                    type="button"
                    disabled={engineActionLoading === "stop"}
                    onClick={handleStopEngine}
                    className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={engineActionLoading === "discovery"}
                    onClick={handleStartDiscovery}
                    className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Play className="w-2.5 h-2.5 fill-white" />
                    <span>Start</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-[11px] text-white/70 leading-relaxed font-normal">
              <span className="font-semibold text-white">{phoneReadyCount} of {totalClinics}</span> clinics normalized with phone numbers.
            </p>
          </div>

          {/* Engine Card 2: Demo Factory */}
          <div
            onClick={() => onNavigate("factory")}
            className="bg-[#1C1D1F] text-white rounded-[28px] p-4.5 sm:p-5 shadow-sm flex flex-col justify-between space-y-3 hover:scale-[1.01] transition-transform cursor-pointer group relative"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold tracking-tight text-white group-hover:text-blue-400 transition-colors">
                  Demo Factory
                </h3>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isFactoryRunning ? "bg-blue-400 animate-pulse" : "bg-[#3B63FB]"
                    }`}
                  />
                  <span className="text-[11px] text-white/70 font-medium">
                    {isFactoryRunning ? "Recording demos..." : `Buffer Health: ${bufferHealthPct}%`}
                  </span>
                </div>
              </div>

              {/* Progress Ring / Action Button */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full border-2 border-[#3B63FB] flex items-center justify-center text-[9px] font-black text-white">
                  {demoPct}%
                </div>

                {isFactoryRunning ? (
                  <button
                    type="button"
                    disabled={engineActionLoading === "stop"}
                    onClick={handleStopEngine}
                    className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={engineActionLoading === "factory"}
                    onClick={handleStartFactory}
                    className="px-2.5 py-1 rounded-full bg-[#3B63FB] hover:bg-blue-500 text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Play className="w-2.5 h-2.5 fill-white" />
                    <span>Start</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-[11px] text-white/70 leading-relaxed font-normal">
              <span className="font-semibold text-white">{demosBuiltCount} of {totalClinics}</span> clinic packages generated across /modern, /premium, /warm templates.
            </p>
          </div>

          {/* Engine Card 3: Outreach Automation */}
          <div
            onClick={() => onNavigate("outreach")}
            className="bg-[#1C1D1F] text-white rounded-[28px] p-4.5 sm:p-5 shadow-sm flex flex-col justify-between space-y-3 hover:scale-[1.01] transition-transform cursor-pointer group relative"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold tracking-tight text-white group-hover:text-amber-400 transition-colors text-sm">
                  Outreach Automation
                </h3>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isOutreachRunning
                        ? "bg-amber-400 animate-pulse"
                        : globalAutomationEnabled
                        ? "bg-[#F5C451]"
                        : "bg-slate-400"
                    }`}
                  />
                  <span className="text-[11px] text-white/70 font-medium">
                    {isOutreachRunning
                      ? "Dispatching WhatsApp..."
                      : `Autopilot: ${globalAutomationEnabled ? "ACTIVE" : "PAUSED"}`}
                  </span>
                </div>
              </div>

              {/* Progress Ring / Action Button */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full border-2 border-[#F5C451] flex items-center justify-center text-[9px] font-black text-white">
                  {outreachPct}%
                </div>

                {isOutreachRunning ? (
                  <button
                    type="button"
                    disabled={engineActionLoading === "stop"}
                    onClick={handleStopEngine}
                    className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={engineActionLoading === "outreach"}
                    onClick={handleStartOutreach}
                    className="px-2.5 py-1 rounded-full bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Play className="w-2.5 h-2.5 fill-white" />
                    <span>Start</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-[11px] text-white/70 leading-relaxed font-normal">
              <span className="font-semibold text-white">{dispatchedCount}</span> outbound WhatsApp sequences dispatched, <span className="font-semibold text-white">{dncBlockedCount}</span> protected by DNC.
            </p>
          </div>
        </div>
      </div>
    </>
  );
};
