"use client";

import React from "react";
import {
  Activity, ArrowUpRight, Check, CheckCircle2, Download, Eye, MessageSquare,
  Pause, PhoneCall, Play, Plus, RefreshCw, Send, Square, Video, Zap,
} from "lucide-react";
import type { useCockpitOverview } from "./useCockpitOverview";

export type OverviewMiddleRowProps = ReturnType<typeof useCockpitOverview> & { onNavigate: (tab: "attention" | "discovery" | "factory" | "outreach") => void };

export const OverviewMiddleRow: React.FC<OverviewMiddleRowProps> = (props) => {
  const {
    leads, runs, activeHustleId, activeHustle, globalAutomationEnabled,
    setSelectedLeadId, openInboxForLead, openLogCallModal, notify,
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
            ROW 2, LEFT: Compact Daily Tasks Checklist (Pure White Card #FFFFFF, 4 cols)
           ------------------------------------------------------------------- */}
        <div className="lg:col-span-4 bg-white dark:bg-zinc-900 text-[#1C1D1F] dark:text-white rounded-[28px] p-4 shadow-sm border border-[#EBECE8] dark:border-zinc-800 flex flex-col justify-between space-y-3">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight text-[#1C1D1F] dark:text-white">
                Daily Tasks
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#1C1D1F] dark:bg-white text-white dark:text-zinc-900 text-[10px] font-extrabold shadow-2xs">
                {tasksDoneCount}/{tasks.length}
              </span>
            </div>

            <span className="text-[10px] text-[#6B7280] dark:text-zinc-400 font-semibold">
              Today&apos;s checklist
            </span>
          </div>

          {/* Compact Task List (tight space-y-1.5) */}
          <div className="space-y-1.5 py-0.5 flex-1">
            {tasks.map((task) => (
              <div
                key={task.id}
                onClick={() => handleToggleTask(task.id)}
                className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-[#F7F7F5] dark:hover:bg-zinc-800/60 transition-colors cursor-pointer select-none group"
              >
                <div
                  className={`w-4 h-4 rounded-md flex items-center justify-center transition-colors shrink-0 ${
                    task.done ? "bg-[#1C1D1F] dark:bg-white text-white dark:text-zinc-900" : "border-2 border-[#D1D5DB] dark:border-zinc-700"
                  }`}
                >
                  {task.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </div>
                <span
                  className={`text-xs font-medium truncate ${
                    task.done ? "line-through text-[#9CA3AF] dark:text-zinc-500" : "text-[#1C1D1F] dark:text-zinc-100"
                  }`}
                >
                  {task.text}
                </span>
              </div>
            ))}
          </div>

          {/* Compact Inline Form to Add a Task */}
          <form onSubmit={handleAddTask} className="flex items-center gap-1.5 pt-1 border-t border-[#F3F4F0] dark:border-zinc-800">
            <input
              type="text"
              value={newTaskInput}
              onChange={(e) => setNewTaskInput(e.target.value)}
              placeholder="Add daily task..."
              className="flex-1 text-xs px-2.5 py-1 rounded-lg bg-[#F7F7F5] dark:bg-zinc-800 border border-[#EBECE8] dark:border-zinc-700 focus:outline-none focus:border-[#1C1D1F] dark:focus:border-white text-[#1C1D1F] dark:text-white"
            />
            <button
              type="submit"
              className="w-6 h-6 rounded-lg bg-[#1C1D1F] dark:bg-white text-white dark:text-zinc-900 hover:bg-black dark:hover:bg-zinc-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              title="Add task"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* -------------------------------------------------------------------
            ROW 2, RIGHT: Compact Attention & Action Queue ({priorityQueue.length})
           ------------------------------------------------------------------- */}
        <div className="lg:col-span-8 flex flex-col space-y-2">
          {/* Header */}
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold tracking-tight text-[#1C1D1F] dark:text-white">
              Attention & Action Queue ({priorityQueue.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("outreach")}
              className="text-xs font-bold text-[#6B7280] dark:text-zinc-400 hover:text-[#1C1D1F] dark:hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Open Outreach Hub</span>
              <span>&gt;</span>
            </button>
          </div>

          {/* Queue Cards Grid - flex-1 with zero dead gap */}
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-stretch">
            {priorityQueue.length === 0 ? (
              <div className="sm:col-span-2 bg-white dark:bg-zinc-900 rounded-[28px] p-5 shadow-sm border border-[#EBECE8] dark:border-zinc-800 flex flex-col items-center justify-center text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-[#1C1D1F] dark:text-white">
                  All queue items caught up!
                </span>
                <p className="text-[10px] text-[#6B7280] dark:text-zinc-400">
                  No unreplied messages or overdue follow-ups pending right now.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("discovery")}
                  className="px-3 py-1 rounded-full bg-[#1C1D1F] dark:bg-white text-white dark:text-zinc-900 text-xs font-bold hover:bg-black dark:hover:bg-zinc-200 mt-1 cursor-pointer"
                >
                  Discover New Clinics
                </button>
              </div>
            ) : (
              priorityQueue.slice(0, 2).map((item) => (
                <div
                  key={item.leadId}
                  className="bg-white dark:bg-zinc-900 rounded-[28px] p-4 shadow-sm border border-[#EBECE8] dark:border-zinc-800 flex flex-col justify-between space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                        item.isUnreplied
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                      }`}
                    >
                      {item.created}
                    </span>

                    <button
                      type="button"
                      onClick={() => setSelectedLeadId(item.leadId)}
                      className="text-[#9CA3AF] hover:text-[#1C1D1F] p-0.5 cursor-pointer"
                      title="Inspect lead in detail"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="py-0.5">
                    <h3 className="text-xs font-extrabold text-[#1C1D1F] dark:text-white leading-snug truncate">
                      {item.name}
                    </h3>
                    <p className="text-[10px] text-[#6B7280] dark:text-zinc-400 truncate mt-0.5">
                      {item.doctor} · {item.locality}
                    </p>
                    <p className="text-[10px] text-[#1C1D1F] dark:text-zinc-200 font-semibold mt-1 truncate bg-[#F7F7F5] dark:bg-zinc-800 px-2 py-0.5 rounded-lg">
                      {item.reason}
                    </p>
                  </div>

                  {/* 3 Real Action Buttons */}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-[#F3F4F0] dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => {
                        openInboxForLead(item.leadId);
                        notify(`Opened WhatsApp chat for ${item.name}`, "ok");
                      }}
                      className="flex-1 py-1 px-2 rounded-xl bg-[#1C1D1F] text-white hover:bg-black text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-2xs"
                      title="Chat on WhatsApp"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Chat</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        openLogCallModal(item.leadId);
                      }}
                      className="py-1 px-2 rounded-xl bg-[#EBECE8] hover:bg-[#E2E3DF] text-[#1C1D1F] text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      title="Log Call Brief"
                    >
                      <PhoneCall className="w-3 h-3" />
                      <span>Call</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedLeadId(item.leadId)}
                      className="py-1 px-2 rounded-xl bg-[#F7F7F5] hover:bg-[#EBECE8] text-[#1C1D1F] text-[10px] font-bold flex items-center justify-center transition-colors cursor-pointer"
                      title="Inspect Lead"
                    >
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}

            {/* Queue Card 3: Real Autopilot Control / Batch Launcher */}
            {cockpitState?.is_running ? (
              <div
                onClick={handleStopEngine}
                className="bg-rose-50 border-2 border-rose-300 rounded-[28px] p-4 flex flex-col items-center justify-center text-center hover:bg-rose-100 transition-all cursor-pointer group space-y-1"
              >
                <div className="w-7 h-7 rounded-full bg-rose-600 text-white flex items-center justify-center mb-1 shadow-xs">
                  <Square className="w-3.5 h-3.5 fill-white" />
                </div>
                <span className="text-xs font-extrabold text-rose-900">
                  Stop Autopilot Run
                </span>
                <span className="text-[10px] text-rose-700 font-medium truncate max-w-[150px]">
                  {cockpitState.active_task || "Pipeline job active"}
                </span>
              </div>
            ) : (
              <div
                onClick={() => onNavigate("factory")}
                className="border-2 border-dashed border-[#D1D5DB] dark:border-zinc-700 rounded-[28px] p-4 flex flex-col items-center justify-center text-center hover:bg-white dark:hover:bg-zinc-800 hover:border-[#1C1D1F] dark:hover:border-zinc-400 transition-all cursor-pointer group space-y-1"
              >
                <div className="w-7 h-7 rounded-full bg-[#EBECE8] dark:bg-zinc-800 group-hover:bg-[#1C1D1F] dark:group-hover:bg-white group-hover:text-white dark:group-hover:text-zinc-900 text-[#1C1D1F] dark:text-zinc-300 flex items-center justify-center transition-colors mb-1">
                  <Plus className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-extrabold text-[#1C1D1F] dark:text-white">
                  + Open Demo Factory
                </span>
                <span className="text-[10px] text-[#8E8F94] dark:text-zinc-400 font-medium">
                  {demosBuiltCount < totalClinics
                    ? `${totalClinics - demosBuiltCount} clinics need demos`
                    : "All demos built"}
                </span>
              </div>
            )}
          </div>
        </div>
    </>
  );
};
