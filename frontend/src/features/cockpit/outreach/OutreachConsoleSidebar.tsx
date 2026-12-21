"use client";

import React from "react";
import { motion } from "framer-motion";
import { Send, Mail, Square, Sparkles } from "lucide-react";

export const OUTREACH_PIPELINE_STEPS = [
  { id: "batch", label: "Queued batch", keywords: ["queue", "batch", "loaded", "queued"] },
  { id: "dnc", label: "Validating DNC & 60s guard", keywords: ["dnc", "guard", "validat", "safety", "check"] },
  { id: "session", label: "Warming up channel session", keywords: ["warm", "session", "browser", "connect", "channel", "client"] },
  { id: "pitch", label: "Dispatching personalized pitch", keywords: ["dispatch", "send", "pitch", "message", "payload", "transmitting"] },
  { id: "telemetry", label: "Logging telemetry & pacing", keywords: ["log", "telemetry", "pacing", "jitter", "complete", "sent", "delay"] },
];

const CheckFilled = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className || "w-4 h-4 text-emerald-400"}
  >
    <path
      fillRule="evenodd"
      d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.74-5.25Z"
      clipRule="evenodd"
    />
  </svg>
);

const CheckOutline = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.75}
    stroke="currentColor"
    className={className || "w-4 h-4 text-zinc-600"}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
    />
  </svg>
);

interface ChannelOption {
  id: "whatsapp" | "email" | "instagram";
  label: string;
  icon: React.ElementType;
  color: string;
}

interface OutreachConsoleSidebarProps {
  configuredChannels: ChannelOption[];
  channelTab: "whatsapp" | "email" | "instagram";
  onChannelTabChange: (channel: "whatsapp" | "email" | "instagram") => void;
  activeStageIndex: number;
  isOutreachRunning: boolean;
  isWaRunning: boolean;
  isEmailRunning: boolean;
  isIgRunning: boolean;
  dryRunMode: boolean;
  handleSimulateSend: (channel: "WA" | "EMAIL" | "FALLBACK") => void;
  handleStopAutomation: () => void;
  waSent: number;
  waLimit: number;
  waPct: number;
  waTargetLabel: string;
  emailSent: number;
  emailLimit: number;
  emailPct: number;
  emailTargetLabel: string;
  igSent: number;
  igLimit: number;
  igPct: number;
  igTargetLabel: string;
}

export const OutreachConsoleSidebar: React.FC<OutreachConsoleSidebarProps> = ({
  configuredChannels,
  channelTab,
  onChannelTabChange,
  activeStageIndex,
  isOutreachRunning,
  isWaRunning,
  isEmailRunning,
  isIgRunning,
  dryRunMode,
  handleSimulateSend,
  handleStopAutomation,
  waSent,
  waLimit,
  waPct,
  waTargetLabel,
  emailSent,
  emailLimit,
  emailPct,
  emailTargetLabel,
  igSent,
  igLimit,
  igPct,
  igTargetLabel,
}) => {
  return (
    <div className="col-span-12 lg:col-span-4 border-l border-zinc-800/80 bg-zinc-900/40 p-4 pb-5 flex flex-col justify-between">
      <div className="space-y-2.5">
        {configuredChannels.length > 1 && (
          <div
            className={`grid gap-1 p-1 rounded-xl bg-zinc-900 border border-zinc-800 ${
              configuredChannels.length === 2 ? "grid-cols-2" : "grid-cols-3"
            }`}
          >
            {configuredChannels.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onChannelTabChange(c.id)}
                className={`py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  channelTab === c.id
                    ? "bg-zinc-800 text-white shadow-xs font-bold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <c.icon className={`w-3 h-3 ${c.color}`} />
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        )}

        {channelTab === "whatsapp" && (
          <div className="space-y-1.5 pt-0.5 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 font-bold border border-emerald-500/30">
                #1 PRIORITY
              </span>
              <span className="text-zinc-300">
                {waSent} / {waLimit} Quota ({waPct}%)
              </span>
            </div>
            <div className="w-full bg-zinc-800 rounded-full h-1.5 overflow-hidden">
              <div className="bg-emerald-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${waPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-0.5">
              <span>Delay: <span className="text-zinc-300 font-medium">4-7m jitter</span></span>
              <span className="text-[10px] text-zinc-500">Paced auto-throttle</span>
            </div>
            <div className="text-[10px] text-zinc-400 pt-0.5 flex items-center gap-1.5 min-w-0" title={waTargetLabel}>
              <span className="text-zinc-500 shrink-0 font-mono">Next:</span>
              <span className="font-semibold text-zinc-200 truncate">{waTargetLabel}</span>
            </div>
          </div>
        )}

        {channelTab === "email" && (
          <div className="space-y-1.5 pt-0.5 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-sky-500/15 text-sky-400 font-bold border border-sky-500/30">
                #2 PRIORITY
              </span>
              <span className="text-zinc-300">
                {emailSent} / {emailLimit} Quota ({emailPct}%)
              </span>
            </div>
            <div className="w-full bg-zinc-800 rounded-full h-1.5 overflow-hidden">
              <div className="bg-sky-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${emailPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-0.5">
              <span>Delay: <span className="text-zinc-300 font-medium">2m spacing</span></span>
              <span className="text-[10px] text-zinc-500">Fixed interval</span>
            </div>
            <div className="text-[10px] text-zinc-400 pt-0.5 flex items-center gap-1.5 min-w-0" title={emailTargetLabel}>
              <span className="text-zinc-500 shrink-0 font-mono">Next:</span>
              <span className="font-semibold text-zinc-200 truncate">{emailTargetLabel}</span>
            </div>
          </div>
        )}

        {channelTab === "instagram" && (
          <div className="space-y-1.5 pt-0.5 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-pink-500/15 text-pink-400 font-bold border border-pink-500/30">
                FALLBACK
              </span>
              <span className="text-zinc-300">
                {igSent} / {igLimit} Quota ({igPct}%)
              </span>
            </div>
            <div className="w-full bg-zinc-800 rounded-full h-1.5 overflow-hidden">
              <div className="bg-pink-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${igPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-0.5">
              <span>Rule: <span className="font-semibold text-pink-400">On WA Fail</span></span>
              <span className="text-[10px] text-zinc-500">Smart fallback</span>
            </div>
            <div className="text-[10px] text-zinc-400 pt-0.5 flex items-center gap-1.5 min-w-0" title={igTargetLabel}>
              <span className="text-zinc-500 shrink-0 font-mono">Next:</span>
              <span className="font-semibold text-zinc-200 truncate">{igTargetLabel}</span>
            </div>
          </div>
        )}

        <div className="mt-2 pt-2 border-t border-zinc-800/80">
          <div className="relative overflow-hidden [mask-image:linear-gradient(to_bottom,white_85%,transparent_100%)]">
            <div className="space-y-1 py-0.5">
              {OUTREACH_PIPELINE_STEPS.map((step, idx) => {
                const isDone = activeStageIndex > idx;
                const isActive = isOutreachRunning ? activeStageIndex === idx : activeStageIndex > 0 && activeStageIndex === idx;
                const distance = Math.abs(idx - activeStageIndex);
                const opacity = isDone ? 0.85 : isActive ? 1 : Math.max(1 - distance * 0.28, 0.25);

                return (
                  <motion.div
                    key={step.id}
                    initial={{ opacity: 0, y: -(idx * 3) }}
                    animate={{ opacity, y: -(activeStageIndex * 1.5) }}
                    transition={{ duration: 0.45, ease: "easeInOut" }}
                    className="flex items-center justify-between text-[11px] font-mono py-0.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isDone ? (
                        <CheckFilled className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : isActive ? (
                        <div className="relative flex items-center justify-center w-3.5 h-3.5 shrink-0">
                          <span className="animate-ping absolute inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 opacity-60" />
                          <CheckOutline className="w-3.5 h-3.5 text-emerald-400 relative shrink-0" />
                        </div>
                      ) : (
                        <CheckOutline className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                      )}
                      <span
                        className={`truncate ${
                          isActive
                            ? "text-white font-bold drop-shadow-[0_0_8px_rgba(52,211,153,0.3)]"
                            : isDone
                            ? "text-zinc-300 font-medium"
                            : "text-zinc-500"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                    <span
                      className={`text-[9px] font-mono shrink-0 pl-1.5 ${
                        isActive ? "text-emerald-400 font-bold" : isDone ? "text-zinc-400" : "text-zinc-600"
                      }`}
                    >
                      {isDone ? "done" : isActive ? "active" : "wait"}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-2">
        {channelTab === "whatsapp" && (
          isWaRunning ? (
            <button
              type="button"
              onClick={handleStopAutomation}
              className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop WhatsApp Automation</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSimulateSend("WA")}
              className="w-full bg-white hover:bg-zinc-200 text-zinc-900 rounded-xl py-2 px-3 text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-emerald-600" />
              <span>Send WA {dryRunMode ? "(Dry-Run)" : "Live"}</span>
            </button>
          )
        )}

        {channelTab === "email" && (
          isEmailRunning ? (
            <button
              type="button"
              onClick={handleStopAutomation}
              className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Email Automation</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSimulateSend("EMAIL")}
              className="w-full bg-white hover:bg-zinc-200 text-zinc-900 rounded-xl py-2 px-3 text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-sky-600" />
              <span>Send Mail {dryRunMode ? "(Dry-Run)" : "Live"}</span>
            </button>
          )
        )}

        {channelTab === "instagram" && (
          isIgRunning ? (
            <button
              type="button"
              onClick={handleStopAutomation}
              className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop IG Automation</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSimulateSend("FALLBACK")}
              className="w-full bg-white hover:bg-zinc-200 text-zinc-900 rounded-xl py-2 px-3 text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-pink-600" />
              <span>Send IG {dryRunMode ? "(Dry-Run)" : "Live"}</span>
            </button>
          )
        )}
      </div>
    </div>
  );
};
