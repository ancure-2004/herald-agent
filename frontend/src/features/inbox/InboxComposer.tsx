"use client";

import React from "react";
import {
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Lead } from "@/types";

export interface ReplySuggestion {
  category: string;
  text: string;
  tone: string;
}

interface InboxComposerProps {
  activeLead: Lead;
  composerText: string;
  setComposerText: (val: string) => void;
  localAutomation: boolean;
  setLocalAutomation: (val: boolean) => void;
  isSending: boolean;
  isLeadCardDocked: boolean;
  showAiPopover: boolean;
  setShowAiPopover: (val: boolean) => void;
  aiPopoverRef: React.RefObject<HTMLDivElement | null>;
  loadingSuggestions: boolean;
  aiSuggestions: ReplySuggestion[];
  onToggleAiPopover: () => void;
  onFetchSuggestions: (leadId: number) => void;
  onSendMessage: (e?: React.FormEvent) => void;
}

export function InboxComposer({
  activeLead,
  composerText,
  setComposerText,
  localAutomation,
  setLocalAutomation,
  isSending,
  isLeadCardDocked,
  showAiPopover,
  setShowAiPopover,
  aiPopoverRef,
  loadingSuggestions,
  aiSuggestions,
  onToggleAiPopover,
  onFetchSuggestions,
  onSendMessage,
}: InboxComposerProps) {
  return (
    <div className="relative border-t border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#18181B] shrink-0">
      {/* Dark Charcoal On-Demand AI Replies Button */}
      <div className="absolute -top-3 left-4 z-20">
        <button
          type="button"
          onClick={onToggleAiPopover}
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border shadow-xs transition-all cursor-pointer ${
            showAiPopover
              ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 scale-105"
              : "bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 border-zinc-800 dark:border-zinc-200"
          }`}
          title="Generate or view on-demand AI reply suggestions"
        >
          <Sparkles className={`w-3 h-3 ${loadingSuggestions ? "animate-spin" : ""}`} />
          <span>AI Replies</span>
          {aiSuggestions.length > 0 && !showAiPopover && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          )}
        </button>
      </div>

      {/* Floating AI Reply Suggestions Popover */}
      {showAiPopover && (
        <div
          ref={aiPopoverRef}
          className="absolute bottom-full left-4 mb-2 z-30 w-[calc(100%-2rem)] sm:w-[480px] max-w-lg rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-[#27272A] shadow-2xl p-3.5 space-y-2.5 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-[#27272A]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-white">
              <Sparkles className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />
              <span>3 AI Reply Suggestions (Click to Populate)</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => activeLead?.id && onFetchSuggestions(activeLead.id)}
                disabled={loadingSuggestions}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                title="Generate fresh suggestions"
              >
                <RefreshCw className={`w-3 h-3 ${loadingSuggestions ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAiPopover(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                title="Close popover (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {loadingSuggestions ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
              <Loader2 className="w-5 h-5 animate-spin text-zinc-600 dark:text-zinc-400" />
              <span>Crafting contextual suggestions for {activeLead.name}...</span>
            </div>
          ) : aiSuggestions.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 space-y-2">
              <p>No AI suggestions loaded.</p>
              <button
                type="button"
                onClick={() => activeLead?.id && onFetchSuggestions(activeLead.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 text-xs font-semibold"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Suggestions</span>
              </button>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
              {aiSuggestions.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setComposerText(item.text);
                    setShowAiPopover(false);
                  }}
                  className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-[#27272A]/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-[#3F3F46] hover:border-zinc-900/20 dark:hover:border-slate-500 transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      {item.category}
                    </span>
                    <span className="text-[9px] text-slate-400 font-medium capitalize">
                      {item.tone}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed group-hover:text-zinc-900 dark:group-hover:text-white line-clamp-2">
                    {item.text}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Composer Form */}
      <form onSubmit={onSendMessage} className="p-4 pt-4 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Dispatch Mode:
            </span>
            <button
              type="button"
              onClick={() => setLocalAutomation(!localAutomation)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                localAutomation ? "bg-zinc-900 dark:bg-zinc-100" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white dark:bg-[#18181B] shadow-lg ring-0 transition duration-200 ease-in-out ${
                  localAutomation ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
            <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              {localAutomation ? (
                <span className="text-zinc-900 dark:text-white font-semibold">
                  Automation ON (Queue for Playwright)
                </span>
              ) : (
                <span className="text-slate-500">
                  Automation OFF (Direct wa.me URL)
                </span>
              )}
            </span>
          </div>

          <span className="text-[10px] text-slate-400 hidden sm:inline">
            Enter to send, Shift+Enter for new line
          </span>
        </div>

        <div className={`flex items-end gap-2.5 ${!isLeadCardDocked ? "pr-36 sm:pr-40" : ""}`}>
          <textarea
            rows={2}
            value={composerText}
            onChange={(e) => setComposerText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSendMessage();
              }
            }}
            placeholder="Type a message or click AI Replies above..."
            className="flex-1 p-3 rounded-2xl text-xs bg-slate-50 dark:bg-[#27272A] border border-slate-200 dark:border-[#3F3F46] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 resize-none leading-relaxed font-sans"
          />

          <button
            type="submit"
            disabled={isSending || !composerText.trim()}
            className="bg-zinc-900 hover:bg-zinc-800 disabled:bg-slate-200 disabled:text-slate-400 dark:bg-zinc-100 dark:hover:bg-white dark:disabled:bg-slate-800 dark:disabled:text-slate-500 text-white dark:text-zinc-900 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-sm transition-all flex items-center gap-2 shrink-0 cursor-pointer"
          >
            {isSending ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : localAutomation ? (
              <>
                <Send className="w-4 h-4 text-emerald-400" />
                <span>Queue</span>
              </>
            ) : (
              <>
                <ExternalLink className="w-4 h-4 text-emerald-400" />
                <span>Open WhatsApp</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
