"use client";

import React from "react";
import { MessageSquare, Search } from "lucide-react";
import { Lead } from "@/types";

interface InboxThreadListProps {
  filteredLeads: Lead[];
  activeLead: Lead | null;
  searchFilter: string;
  setSearchFilter: (val: string) => void;
  statusFilter: "all" | "unreplied" | "followup" | "replied";
  setStatusFilter: (val: "all" | "unreplied" | "followup" | "replied") => void;
  mobileViewingThread: boolean;
  onSelectLead: (leadId: number) => void;
}

export function InboxThreadList({
  filteredLeads,
  activeLead,
  searchFilter,
  setSearchFilter,
  statusFilter,
  setStatusFilter,
  mobileViewingThread,
  onSelectLead,
}: InboxThreadListProps) {
  return (
    <div
      className={`w-full sm:w-64 md:w-72 shrink-0 flex flex-col rounded-3xl bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#27272A] shadow-sm overflow-hidden ${
        mobileViewingThread ? "hidden sm:flex" : "flex"
      }`}
    >
      {/* Search & Header */}
      <div className="p-3.5 border-b border-slate-100 dark:border-[#27272A] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#27272A] text-zinc-800 dark:text-zinc-200 flex items-center justify-center">
              <MessageSquare className="w-3.5 h-3.5" />
            </div>
            <h1 className="text-xs font-bold tracking-tight text-zinc-900 dark:text-white">
              WhatsApp Inbox
            </h1>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#27272A] text-slate-500 font-semibold">
            {filteredLeads.length} leads
          </span>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search clinic, doctor, phone..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-[#27272A]/80 border border-slate-200 dark:border-[#3F3F46]/80 focus:outline-none focus:ring-2 focus:ring-slate-400 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 font-sans"
          />
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {[
            { id: "all", label: "All" },
            { id: "unreplied", label: "Unreplied" },
            { id: "followup", label: "Follow-up" },
            { id: "replied", label: "Replied" },
          ].map((chip) => (
            <button
              key={chip.id}
              onClick={() => setStatusFilter(chip.id as "all" | "unreplied" | "followup" | "replied")}
              className={`px-2 py-0.5 rounded-lg text-[10px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                statusFilter === chip.id
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs font-semibold"
                  : "bg-slate-100 dark:bg-[#27272A] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lead Conversation Items */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
        {filteredLeads.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No conversations matching &quot;{searchFilter}&quot;
          </div>
        ) : (
          filteredLeads.map((lead) => {
            const isSelected = activeLead?.id === lead.id;
            const messages = lead.messages || [];
            const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
            const hasInboundUnreplied =
              lastMessage?.direction === "inbound" || Boolean((lead as { needs_followup?: boolean }).needs_followup);

            const isDNC = Boolean(
              lead.do_not_contact ||
                (lastMessage?.text &&
                  /mat bhejo|stop|unsubscribe|don'?t message|not interested|remove me/i.test(
                    lastMessage.text
                  ))
            );

            return (
              <button
                key={lead.id}
                onClick={() => onSelectLead(lead.id)}
                className={`w-full text-left p-3 transition-all flex items-start gap-2.5 cursor-pointer ${
                  isSelected
                    ? "bg-slate-50/90 dark:bg-[#27272A]/50 border-l-3 border-l-zinc-900 dark:border-l-zinc-100"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40 border-l-3 border-l-transparent"
                }`}
              >
                <div className="relative shrink-0 mt-0.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs ${
                      isSelected
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs"
                        : "bg-slate-100 text-zinc-800 dark:bg-[#27272A] dark:text-zinc-200 border border-slate-200/80 dark:border-[#3F3F46]"
                    }`}
                  >
                    {lead.name.slice(0, 2).toUpperCase()}
                  </div>
                  {hasInboundUnreplied && !isDNC && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white dark:border-slate-900 animate-pulse" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <h2 className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                      {lead.name}
                    </h2>
                    {lastMessage && (
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        {new Date(lastMessage.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 truncate mb-1">
                    <span>{lead.doctor_name || "Doctor"}</span>
                    <span>•</span>
                    <span>{lead.locality || "Delhi NCR"}</span>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 truncate line-clamp-1">
                    {lastMessage ? (
                      <>
                        {lastMessage.direction === "outbound" && (
                          <span className="text-slate-400 font-medium">You: </span>
                        )}
                        {lastMessage.text}
                      </>
                    ) : (
                      <span className="italic text-slate-400">Ready for initial outreach</span>
                    )}
                  </p>

                  {(isDNC || hasInboundUnreplied) && (
                    <div className="flex items-center gap-1.5 mt-1.5">
                      {isDNC ? (
                        <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/40">
                          Opted Out / DNC
                        </span>
                      ) : hasInboundUnreplied ? (
                        <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/40">
                          Needs Reply
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
