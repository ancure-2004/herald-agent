"use client";

import React from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import { Lead } from "@/types";

interface InboxChatMessagesProps {
  activeLead: Lead;
  chatScrollRef: React.RefObject<HTMLDivElement | null>;
}

export function InboxChatMessages({ activeLead, chatScrollRef }: InboxChatMessagesProps) {
  return (
    <div
      ref={chatScrollRef}
      className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50/50 dark:bg-[#09090B]/20"
    >
      {/* Channel Invariant Notice */}
      <div className="max-w-md mx-auto text-center p-2.5 rounded-2xl bg-slate-100/70 dark:bg-[#27272A]/50 border border-slate-200/80 dark:border-[#3F3F46]/80 text-[11px] text-slate-500 dark:text-zinc-400 space-y-0.5">
        <div className="font-semibold text-slate-700 dark:text-zinc-300 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" />
          <span>Channel Restricted: WhatsApp Only</span>
        </div>
        <p>Dental clinic outreach in Delhi NCR is strictly constrained to 1-on-1 WhatsApp messages.</p>
      </div>

      {!activeLead.messages || activeLead.messages.length === 0 ? (
        <div className="text-center py-12 space-y-2">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#27272A] flex items-center justify-center mx-auto text-slate-400">
            <MessageSquare className="w-6 h-6" />
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No messages logged yet. Use the composer or AI suggestions below to begin outreach!
          </p>
        </div>
      ) : (
        activeLead.messages.map((msg) => {
          const isOutbound = msg.direction === "outbound";
          const isInbound = msg.direction === "inbound";
          const deliveryStatus = (msg as { delivery_status?: string }).delivery_status || "sent";

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isOutbound ? "items-end" : "items-start"}`}
            >
              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mb-1 px-1">
                <span>{isInbound ? activeLead.doctor_name || activeLead.name : "Herald Autopilot"}</span>
                <span>•</span>
                <span>
                  {new Date(msg.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>

              <div
                className={`max-w-[85%] sm:max-w-md rounded-2xl px-4 py-3 text-xs leading-relaxed space-y-1.5 ${
                  isOutbound
                    ? "bg-zinc-900 text-white rounded-tr-sm shadow-sm border border-zinc-800"
                    : "bg-white dark:bg-[#27272A] text-zinc-800 dark:text-zinc-100 border border-slate-200/80 dark:border-[#3F3F46] rounded-tl-sm shadow-xs"
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {isOutbound && (
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    {deliveryStatus === "queued" && (
                      <span className="flex items-center gap-1 bg-zinc-800/90 text-zinc-300 border border-zinc-700/80 rounded-full px-2 py-0.5 text-[10px] font-medium font-mono">
                        <Clock className="w-3 h-3 animate-spin text-zinc-400" />
                        <span>Queued</span>
                      </span>
                    )}
                    {deliveryStatus === "sent" && (
                      <span className="flex items-center gap-1 bg-zinc-800/90 text-zinc-300 border border-zinc-700/80 rounded-full px-2 py-0.5 text-[10px] font-medium font-mono">
                        <CheckCheck className="w-3 h-3 text-emerald-400" />
                        <span>Sent (Playwright)</span>
                      </span>
                    )}
                    {deliveryStatus === "sent_manually" && (
                      <span className="flex items-center gap-1 bg-zinc-800/90 text-zinc-300 border border-zinc-700/80 rounded-full px-2 py-0.5 text-[10px] font-medium font-mono">
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Sent Manually</span>
                      </span>
                    )}
                    {deliveryStatus === "failed" && (
                      <span className="flex items-center gap-1 bg-rose-950/80 text-rose-300 border border-rose-800/80 rounded-full px-2 py-0.5 text-[10px] font-medium font-mono">
                        <AlertCircle className="w-3 h-3 text-rose-400" />
                        <span>Failed</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
