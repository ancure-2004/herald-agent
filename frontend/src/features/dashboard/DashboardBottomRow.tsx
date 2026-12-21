"use client";

import React from "react";
import { Calendar, Clock, MoreVertical, TrendingUp } from "lucide-react";
import { CRMTab } from "@/context/CRMContext";

export interface PipelineRowItem {
  id: number;
  name: string;
  locality: string;
  milestone: string;
  stageStep: number;
  fitScore: number;
  nextAction: string;
  avatar: string;
}

export interface FollowUpItem {
  id: number;
  date: string;
  day: string;
  title: string;
  clinic: string;
  avatar: string;
}

export interface ActivityItem {
  id: string | number;
  actor: string;
  action: string;
  target: string;
  time: string;
  avatar: string;
}

interface DashboardBottomRowProps {
  pipelineRows: PipelineRowItem[];
  upcomingFollowUps: FollowUpItem[];
  recentActivities: ActivityItem[];
  setActiveTab: (tab: CRMTab) => void;
}

export function DashboardBottomRow({
  pipelineRows,
  upcomingFollowUps,
  recentActivities,
  setActiveTab,
}: DashboardBottomRowProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* Priority Clinic Pipeline (8 Cols) */}
      <div className="lg:col-span-8 p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-slate-700 dark:text-zinc-300" />
              <h2 className="text-xs font-bold text-[#111827] dark:text-white">
                Priority Clinic Pipeline
              </h2>
            </div>
            <p className="text-[10px] text-slate-400 dark:text-zinc-500">
              Track outreach milestones and demo engagement across top clinics.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
              Top {pipelineRows.length} by Fit/Intent
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("table")}
              className="text-[10px] font-semibold text-slate-600 dark:text-zinc-300 hover:text-[#111827] dark:hover:text-white hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-between divide-y divide-slate-100 dark:divide-white/[0.06] border border-slate-100 dark:border-white/[0.06] rounded-xl overflow-hidden bg-slate-50/30 dark:bg-[#18181B]/20">
          {pipelineRows.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-400">
              No clinics in pipeline yet.
            </div>
          ) : (
            pipelineRows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setActiveTab("board")}
                className="w-full flex-1 text-left px-3.5 py-2.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-2.5 min-w-0 w-48 sm:w-56 shrink-0">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#27272A] border border-slate-200/80 dark:border-[#3F3F46] flex items-center justify-center font-bold text-[10px] text-slate-700 dark:text-zinc-200 shrink-0">
                    {row.avatar}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate group-hover:text-slate-600 dark:group-hover:text-white transition-colors">
                      {row.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {row.locality}
                    </div>
                  </div>
                </div>

                <div className="flex-1 min-w-[140px] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#27272A] border border-slate-200/80 dark:border-[#3F3F46] text-[10px] font-semibold text-slate-700 dark:text-zinc-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-900 dark:bg-white shrink-0" />
                      {row.milestone}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
                      Step {row.stageStep}/7
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {[1, 2, 3, 4, 5, 6, 7].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          step <= row.stageStep
                            ? "bg-slate-900 dark:bg-white"
                            : "bg-slate-200 dark:bg-slate-700/70"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="hidden sm:flex flex-col items-end shrink-0 w-32 text-right">
                  <span className="text-xs font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                    {row.fitScore}% Fit
                  </span>
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 truncate max-w-full">
                    {row.nextAction}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right Stacked Cards (4 Cols) */}
      <div className="lg:col-span-4 flex flex-col gap-2.5">
        <div className="p-3 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-slate-700 dark:text-zinc-300" />
              <h3 className="font-bold text-[#111827] dark:text-white text-[11px]">Upcoming Follow-Ups</h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("calls")}
              className="font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer text-[9px]"
            >
              View all
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
            {upcomingFollowUps.length === 0 ? (
              <div className="py-4 text-center text-[10px] text-slate-400 dark:text-zinc-500 font-medium">
                No upcoming follow-ups scheduled.
              </div>
            ) : (
              upcomingFollowUps.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setActiveTab("calls")}
                  className="py-1.5 flex items-center justify-between gap-2 group cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-1 transition-colors"
                >
                  <div className="text-left w-9 shrink-0">
                    <div className="font-bold text-[10px] text-slate-900 dark:text-white font-mono leading-tight">
                      {item.date}
                    </div>
                    <div className="text-[8px] text-slate-400 font-medium">
                      {item.day}
                    </div>
                  </div>
                  <div className="w-0.5 h-6 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0 group-hover:bg-indigo-500 transition-colors" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-semibold text-slate-800 dark:text-zinc-200 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {item.title}
                    </div>
                    <div className="text-[9px] text-slate-400 truncate">
                      {item.clinic}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#27272A] border border-slate-200 dark:border-[#3F3F46] font-bold text-[8px] text-slate-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                      {item.avatar}
                    </div>
                    <MoreVertical className="w-3 h-3 text-slate-400" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-slate-700 dark:text-zinc-300" />
              <h3 className="font-bold text-[#111827] dark:text-white text-[11px]">Recent Activity</h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("board")}
              className="font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer text-[9px]"
            >
              View all
            </button>
          </div>

          <div className="space-y-2">
            {recentActivities.length === 0 ? (
              <div className="py-4 text-center text-[10px] text-slate-400 dark:text-zinc-500 font-medium">
                No recent activity recorded yet.
              </div>
            ) : (
              recentActivities.map((act) => (
                <div key={act.id} className="flex items-start gap-2.5 text-xs">
                  <div className="w-8 h-8 rounded-full bg-[#111827] text-white dark:bg-white dark:text-[#111827] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {act.avatar}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] text-slate-700 dark:text-zinc-300 leading-snug">
                      <span className="font-bold text-slate-900 dark:text-white">{act.actor}</span>{" "}
                      {act.action}{" "}
                      {act.target && (
                        <span className="font-semibold text-[#111827] dark:text-indigo-300">
                          {act.target}
                        </span>
                      )}
                    </div>
                    <div className="text-[9px] text-slate-400 font-mono mt-0.5">
                      {act.time}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
