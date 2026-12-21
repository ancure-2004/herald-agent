"use client";

import React from "react";
import {
  ArrowRight,
  Clock,
  MapPin,
  MessageSquare,
  Phone,
} from "lucide-react";
import { Lead, Stage } from "@/types";
import { formatDoctorName } from "./LeadCard";
import { KanbanSkeleton } from "@/components/ui/Skeleton";

interface FocusedLeadsListProps {
  activeSmartView: string;
  archivedLoading: boolean;
  focusedLeads: Lead[];
  stages: Stage[];
  currentViewLabel: string;
  CurrentViewIcon: React.ComponentType<{ className?: string }>;
  setActiveSmartView: (view: string) => void;
  setSelectedLeadId: (id: number) => void;
  openInboxForLead: (id: number) => void;
  openLogCallModal: (id: number) => void;
}

export function FocusedLeadsList({
  activeSmartView,
  archivedLoading,
  focusedLeads,
  stages,
  currentViewLabel,
  CurrentViewIcon,
  setActiveSmartView,
  setSelectedLeadId,
  openInboxForLead,
  openLogCallModal,
}: FocusedLeadsListProps) {
  return (
    <div className="space-y-3 pb-6">
      {(activeSmartView === "archived" || activeSmartView === "archived_dnc") &&
      archivedLoading &&
      focusedLeads.length === 0 ? (
        <KanbanSkeleton />
      ) : focusedLeads.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center mx-auto text-slate-400">
            <CurrentViewIcon className="w-6 h-6" />
          </div>
          <div className="text-sm font-semibold text-zinc-900 dark:text-white">
            No leads found in &quot;{currentViewLabel}&quot;
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
            There are currently no active leads matching this smart view filter or search criteria.
          </p>
          <button
            onClick={() => setActiveSmartView("all_active")}
            className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100 text-xs font-semibold transition-all cursor-pointer shadow-xs"
          >
            View All Active Pipeline
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {focusedLeads.map((lead) => {
            const stage = stages.find((s) => s.id === lead.stage_id);
            const intentDot =
              (lead.intent_score ?? 0) >= 8
                ? "bg-emerald-500"
                : (lead.intent_score ?? 0) >= 5
                ? "bg-amber-500"
                : "bg-slate-400";

            return (
              <div
                key={lead.id}
                onClick={() => setSelectedLeadId(lead.id)}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-white/[0.15] transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 group"
              >
                {/* Left: Clinic / Doctor info */}
                <div className="flex items-start gap-3 min-w-0 md:w-1/3">
                  <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center font-semibold text-xs shrink-0">
                    {lead.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {lead.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 mt-0.5 truncate">
                      {lead.doctor_name && (
                        <span className="font-medium text-slate-700 dark:text-zinc-300">
                          {formatDoctorName(lead.doctor_name)} &bull;
                        </span>
                      )}
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{lead.locality || lead.city}</span>
                    </div>
                  </div>
                </div>

                {/* Middle: Stage & Scores & Next Action */}
                <div className="flex flex-wrap items-center gap-2 md:gap-4 flex-1">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.08]">
                    {stage?.name || "Pipeline Lead"}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-slate-100 dark:bg-white/[0.06] text-zinc-800 dark:text-zinc-200 border border-slate-200/60 dark:border-white/[0.06]">
                      Fit {lead.fit_score}%
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border border-slate-200/60 dark:border-white/[0.06] flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${intentDot} shrink-0`} />
                      Intent {lead.intent_score}
                    </span>
                  </div>

                  {lead.next_action && (
                    <div className="text-xs text-slate-600 dark:text-zinc-300 flex items-center gap-1.5 max-w-xs truncate">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        <strong className="text-slate-800 dark:text-zinc-200">Next: </strong>
                        {lead.next_action}
                      </span>
                      {lead.next_action_due_at && (
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          ({new Date(lead.next_action_due_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Right: Deal Value & Quick Actions */}
                <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-white/[0.08]">
                  <div className="text-right mr-1">
                    <div className="text-xs font-mono font-semibold text-slate-700 dark:text-zinc-300 tabular-nums">
                      ₹{(lead.deal_value_inr || 25000).toLocaleString()}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openInboxForLead(lead.id);
                    }}
                    className="py-1.5 px-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white border border-slate-200/70 dark:border-white/[0.08] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Open WhatsApp chat"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                    <span>Chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openLogCallModal(lead.id);
                    }}
                    className="py-1.5 px-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white border border-slate-200/70 dark:border-white/[0.08] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Log raw call & generate AI notes"
                  >
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>Call</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLeadId(lead.id);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100 text-xs font-semibold flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                  >
                    <span>Inspect</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
