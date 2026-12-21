"use client";

import React from "react";
import { Lead } from "@/types";

export interface TimelineItem {
  id: string;
  type: "message" | "call" | "event";
  timestamp: string;
  title: string;
  description: string;
  badge?: string;
}

export function buildLeadTimeline(lead: Lead): TimelineItem[] {
  return [
    ...(lead.messages || []).map((m) => ({
      id: `msg-${m.id}`,
      type: "message" as const,
      timestamp: m.created_at,
      title: m.direction === "inbound" ? "Received WhatsApp Message" : "Sent WhatsApp Message",
      description: m.text,
      badge: m.direction === "inbound" ? "Inbound" : "Outbound",
    })),
    ...((lead as Lead & { calls?: Array<{ id: number; created_at: string; outcome?: string; summary?: string; raw_text?: string; duration_seconds?: number }> }).calls || []).map((c) => ({
      id: `call-${c.id}`,
      type: "call" as const,
      timestamp: c.created_at,
      title: `Logged Call (${c.outcome || "Interested"})`,
      description: c.summary || c.raw_text || "Call completed with clinic.",
      badge: `${c.duration_seconds || 60}s`,
    })),
    ...(lead.events || []).map((e) => ({
      id: `event-${e.id}`,
      type: "event" as const,
      timestamp: e.created_at,
      title: `Demo Interaction · ${e.event_type || "view"}`,
      description: `Viewed ${e.section || "demo"} section for ${e.duration_seconds || 15}s.`,
      badge: e.design_chosen || "Viewed",
    })),
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function LeadDetailTimeline({ timelineItems }: { timelineItems: TimelineItem[] }) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
        <span className="font-semibold uppercase tracking-wider text-[11px]">
          Live Activity Timeline ({timelineItems.length})
        </span>
        <span className="text-[10px] text-slate-400 font-mono">Chronological</span>
      </div>

      {timelineItems.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#18181B]/40 border border-slate-200/60 dark:border-[#27272A]/60 text-center text-xs text-slate-400">
          No recorded activity yet.
        </div>
      ) : (
        <div className="max-h-[300px] overflow-y-auto pr-1 pl-1">
          <div className="ml-2.5 border-l border-slate-200 dark:border-[#3F3F46] space-y-3 my-2">
            {timelineItems.map((item) => (
              <div key={item.id} className="relative pl-4">
                <div className="absolute -left-[5.5px] top-1.5 w-2.5 h-2.5 rounded-full bg-white dark:bg-[#18181B] border-2 border-zinc-800 dark:border-zinc-200" />
                <div className="bg-slate-50/60 hover:bg-slate-50 dark:bg-[#18181B]/40 dark:hover:bg-slate-900/80 border border-slate-200/60 dark:border-[#27272A]/80 rounded-xl px-3 py-2 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate min-w-0">
                      {item.title}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.badge && (
                        <span className="bg-white dark:bg-[#27272A] border border-slate-200/80 dark:border-[#3F3F46] text-slate-600 dark:text-zinc-300 text-[10px] px-1.5 py-0.5 rounded font-mono">
                          {item.badge}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(item.timestamp).toLocaleDateString([], { month: "short", day: "numeric" })}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed line-clamp-2">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
