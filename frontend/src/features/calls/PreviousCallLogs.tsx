"use client";

import React from "react";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ShieldAlert,
  Sparkles,
  Target,
} from "lucide-react";

export interface StructuredCall {
  id: number;
  call_id?: number;
  lead_id: number;
  raw_text: string;
  summary: string;
  interests: string[];
  objections: string[];
  commitments: Array<{ who_owes_it?: string; what?: string; raw_phrase?: string; due_at?: string } | string>;
  next_steps: string[];
  prep_brief: string;
  duration_seconds: number;
  outcome: string;
  created_at: string;
}

interface PreviousCallLogsProps {
  leadName: string;
  callsList: StructuredCall[];
  expandedCallId: number | null;
  setExpandedCallId: (id: number | null) => void;
}

export function PreviousCallLogs({
  leadName,
  callsList,
  expandedCallId,
  setExpandedCallId,
}: PreviousCallLogsProps) {
  return (
    <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4 self-start">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
            Previous Call Logs
          </h2>
        </div>
        <span className="text-[11px] text-slate-400">
          {callsList.length} call log{callsList.length !== 1 ? "s" : ""}
        </span>
      </div>

      {callsList.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#27272A] text-zinc-600 dark:text-zinc-400 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h3 className="text-xs font-bold text-slate-700 dark:text-zinc-300">
            No Call Logs for {leadName}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
            Log a raw call transcript on the left to see instant AI extraction of Summary, Interests, Objections, Commitments, and Next Steps.
          </p>
        </div>
      ) : (
        callsList.map((call) => {
          const isExpanded = expandedCallId === call.id;

          return (
            <div
              key={call.id}
              className="bg-white dark:bg-[#18181B] rounded-2xl border border-slate-200/80 dark:border-[#27272A] shadow-xs overflow-hidden transition-all"
            >
              <div
                onClick={() => setExpandedCallId(isExpanded ? null : call.id)}
                className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#27272A] text-zinc-800 dark:text-zinc-200 flex items-center justify-center font-bold text-xs shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 capitalize">
                        {call.outcome.replace("_", " ")}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#27272A] text-slate-500">
                        {call.duration_seconds}s
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {call.created_at
                        ? new Date(call.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            month: "short",
                            day: "numeric",
                          })
                        : "-"}
                    </span>
                  </div>
                </div>

                {isExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </div>

              {!isExpanded && (
                <div className="px-4 pb-3.5 pt-1 border-t border-slate-100/80 dark:border-[#27272A]/80 flex flex-col gap-1.5 text-xs bg-slate-50/40 dark:bg-[#09090B]/20">
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 line-clamp-1 leading-relaxed">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">Summary: </span>
                    {call.summary || call.raw_text || "No summary recorded."}
                  </p>

                  {call.next_steps && call.next_steps.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-[#27272A] text-zinc-700 dark:text-zinc-300 border border-slate-200 dark:border-[#3F3F46] flex items-center gap-1 truncate max-w-full">
                        <ArrowRight className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                        <span className="truncate">Next: {call.next_steps[0]}</span>
                      </span>
                      {call.next_steps.length > 1 && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          +{call.next_steps.length - 1} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {isExpanded && (
                <div className="p-4 border-t border-slate-100 dark:border-[#27272A] space-y-3.5 text-xs bg-slate-50/40 dark:bg-[#09090B]/20">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5 mb-2">
                      <FileText className="w-3.5 h-3.5" />
                      <span>1. Executive Summary</span>
                    </div>
                    <p className="p-2.5 rounded-xl bg-white dark:bg-[#27272A]/90 border border-slate-200/70 dark:border-[#3F3F46]/70 text-zinc-800 dark:text-zinc-200 leading-relaxed shadow-2xs">
                      {call.summary || "No summary generated."}
                    </p>
                  </div>

                  <div className="border-t border-slate-100 dark:border-[#27272A]/80 pt-3 mt-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5 mb-2">
                      <Target className="w-3.5 h-3.5" />
                      <span>2. Lead Interests &amp; Motivations</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#27272A]/90 border border-slate-200/70 dark:border-[#3F3F46]/70 space-y-1 shadow-2xs">
                      {call.interests && call.interests.length > 0 ? (
                        call.interests.map((interest, idx) => (
                          <div key={idx} className="flex items-start gap-1.5 text-zinc-800 dark:text-zinc-200">
                            <span className="text-emerald-500 font-bold">•</span>
                            <span>{interest}</span>
                          </div>
                        ))
                      ) : (
                        <span className="text-slate-400 italic">No specific interests detected.</span>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 dark:border-[#27272A]/80 pt-3 mt-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5 mb-2">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>3. Objections Raised</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#27272A]/90 border border-slate-200/70 dark:border-[#3F3F46]/70 space-y-1 shadow-2xs">
                      {call.objections && call.objections.length > 0 ? (
                        call.objections.map((obj, idx) => (
                          <div key={idx} className="flex items-start gap-1.5 text-zinc-800 dark:text-zinc-200">
                            <span className="text-amber-500 font-bold">•</span>
                            <span>{obj}</span>
                          </div>
                        ))
                      ) : (
                        <span className="text-slate-400 italic">No major objections raised.</span>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 dark:border-[#27272A]/80 pt-3 mt-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5 mb-2">
                      <CalendarCheck className="w-3.5 h-3.5" />
                      <span>4. Commitments Made</span>
                    </div>
                    <div className="space-y-1.5">
                      {call.commitments && call.commitments.length > 0 ? (
                        call.commitments.map((c, idx) => {
                          const whoStr = typeof c === "object" && c.who_owes_it ? String(c.who_owes_it).trim() : "";
                          const isYou = /^(us|me|our|we|you)$/i.test(whoStr);
                          const whatStr = typeof c === "string" ? c : c.what || c.raw_phrase || "Follow-up commitment";
                          const dueStr = typeof c === "object" && c.due_at ? ` (Due: ${new Date(c.due_at).toLocaleDateString()})` : "";

                          return (
                            <div
                              key={idx}
                              className="bg-slate-50 dark:bg-[#27272A]/60 border border-slate-200/70 dark:border-[#3F3F46]/70 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-200 flex items-start gap-2 shadow-2xs"
                            >
                              {isYou ? (
                                <span className="bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0">
                                  You
                                </span>
                              ) : (
                                <span className="bg-slate-200 dark:bg-slate-700 text-zinc-800 dark:text-zinc-200 text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0">
                                  Doctor
                                </span>
                              )}
                              <span className="leading-relaxed flex-1">
                                {whatStr}{dueStr}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-2.5 rounded-xl bg-white dark:bg-[#27272A]/90 border border-slate-200/70 dark:border-[#3F3F46]/70 text-slate-400 italic shadow-2xs">
                          No formal commitments registered.
                        </div>
                      )}
                    </div>
                  </div>

                  {call.next_steps && call.next_steps.length > 0 && (
                    <div className="border-t border-slate-100 dark:border-[#27272A]/80 pt-3 mt-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5 mb-2">
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>5. Actionable Next Steps</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#27272A]/90 border border-slate-200/70 dark:border-[#3F3F46]/70 space-y-1 shadow-2xs">
                        {call.next_steps.map((step, idx) => (
                          <div key={idx} className="text-zinc-800 dark:text-zinc-200 flex items-start gap-1.5">
                            <span className="text-purple-500 font-bold">→</span>
                            <span>{step}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
