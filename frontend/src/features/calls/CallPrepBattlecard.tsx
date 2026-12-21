"use client";

import React from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { Lead } from "@/types";
import { StructuredCall } from "./PreviousCallLogs";

const REBUTTAL_CARDS = [
  {
    id: "practo",
    title: "Practo vs Website ROI",
    badge: "Competitor Trap",
    points: [
      "Practo charges 30-40% cut or Rs. 800-1,200/lead while listing competing clinics right underneath your profile.",
      "A custom website gives direct WhatsApp OPD bookings with 100% patient ownership and zero recurring commission.",
    ],
  },
  {
    id: "pricing",
    title: "Rs. 15k Breakdown",
    badge: "Complete Turnkey",
    points: [
      "Includes 3 bespoke mobile designs, domain & high-speed cloud hosting, Google Business SEO, and 1-tap WhatsApp booking.",
      "Pays for itself with just 1 dental implant or aligner case from direct Google search discovery.",
    ],
  },
  {
    id: "domain",
    title: "Domain Ownership",
    badge: "100% Doctor-Owned",
    points: [
      "Doctor retains 100% legal ownership of domain, patient inquiries, and branding.",
      "No vendor lock-in or recurring hostage fees; transferrable to your custody anytime.",
    ],
  },
  {
    id: "maps",
    title: "Google Maps 4x Intent",
    badge: "Immediate Action",
    points: [
      "Patients searching 'Dentist near me' have 4x higher purchase intent than passive social media browsers.",
      "Connecting verified Google Maps to an instant-loading mobile site increases WhatsApp inquiries by up to 300%.",
    ],
  },
];

interface CallPrepBattlecardProps {
  activeLead: Lead;
  formatDoctorName: (name?: string | null) => string;
  copiedBrief: boolean;
  handleCopyBrief: () => void;
  loadingBrief: boolean;
  fetchCallBrief: (leadId: number, forceRegenerate?: boolean) => void;
  hasUnresolvedFromLastCall: boolean;
  latestCall: StructuredCall | null;
  parsedBriefLines: string[];
  checkedBriefItems: Record<number, boolean>;
  toggleBriefItem: (index: number) => void;
  activeRebuttalId: string | null;
  setActiveRebuttalId: (id: string | null) => void;
}

export function CallPrepBattlecard({
  activeLead,
  formatDoctorName,
  copiedBrief,
  handleCopyBrief,
  loadingBrief,
  fetchCallBrief,
  hasUnresolvedFromLastCall,
  latestCall,
  parsedBriefLines,
  checkedBriefItems,
  toggleBriefItem,
  activeRebuttalId,
  setActiveRebuttalId,
}: CallPrepBattlecardProps) {
  return (
    <div className="bg-white dark:bg-[#18181B] rounded-2xl border border-slate-200/80 dark:border-[#27272A] p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-xl w-9 h-9 flex items-center justify-center shadow-xs shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <span>Pre-Call Prep Brief: &quot;What to Talk About&quot;</span>
              <span className="bg-slate-100 dark:bg-[#27272A] text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-[#3F3F46] text-[11px] font-medium px-2 py-0.5 rounded-md">
                Live Battlecard
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Doctor: {formatDoctorName(activeLead.doctor_name)} • Phone: {activeLead.primary_phone || "Not set"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleCopyBrief}
            className="p-2 rounded-xl text-xs font-medium bg-white dark:bg-[#27272A] border border-slate-200 dark:border-[#3F3F46] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
            title="Copy brief"
          >
            {copiedBrief ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            onClick={() => fetchCallBrief(activeLead.id, true)}
            disabled={loadingBrief}
            className="p-2 rounded-xl text-xs font-medium bg-white dark:bg-[#27272A] border border-slate-200 dark:border-[#3F3F46] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
            title="Force regenerate brief"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingBrief ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Regenerate</span>
          </button>
        </div>
      </div>

      {hasUnresolvedFromLastCall && latestCall && (
        <div className="bg-slate-50/90 dark:bg-[#27272A]/60 rounded-xl border border-slate-200/80 dark:border-[#3F3F46] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <span>Unresolved from Last Call</span>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              {new Date(latestCall.created_at).toLocaleDateString([], { month: "short", day: "numeric" })}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            {latestCall.commitments && latestCall.commitments.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 mr-1">
                  Commitments:
                </span>
                {latestCall.commitments.map((c: string | { what?: string; raw_phrase?: string }, i: number) => (
                  <span
                    key={i}
                    className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#3F3F46] text-zinc-800 dark:text-zinc-200 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 shadow-2xs"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{typeof c === "string" ? c : c.what || c.raw_phrase || "Follow-up"}</span>
                  </span>
                ))}
              </div>
            )}

            {latestCall.objections && latestCall.objections.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 mr-1">
                  Objections:
                </span>
                {latestCall.objections.map((obj: string, i: number) => (
                  <span
                    key={i}
                    className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#3F3F46] text-zinc-800 dark:text-zinc-200 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 shadow-2xs"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span>{obj}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Talking Points Checklist */}
      <div className="space-y-1.5">
        {loadingBrief ? (
          <div className="flex items-center gap-2 py-4 justify-center text-slate-400 text-xs">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Synthesizing past objections, commitments &amp; doctor context...</span>
          </div>
        ) : parsedBriefLines.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-400 space-y-2">
            <p>No call brief generated yet.</p>
            <button
              type="button"
              onClick={() => fetchCallBrief(activeLead.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Call Brief</span>
            </button>
          </div>
        ) : (
          parsedBriefLines.map((line, idx) => {
            const isCheckable = /^(\d+[\.\)]|\*|-|\u2022)\s*/.test(line);
            const cleanText = line.replace(/^(\d+[\.\)]|\*|-|\u2022)\s*/, "");
            const isChecked = Boolean(checkedBriefItems[idx]);

            if (!isCheckable) {
              return (
                <div key={idx} className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 pb-1 pt-0.5">
                  {line}
                </div>
              );
            }

            return (
              <div
                key={idx}
                onClick={() => toggleBriefItem(idx)}
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer flex items-start gap-2.5 ${
                  isChecked
                    ? "bg-slate-50/50 dark:bg-[#18181B]/40 text-slate-400 dark:text-zinc-500 line-through border border-transparent"
                    : "bg-slate-50/70 hover:bg-slate-100/80 dark:bg-[#27272A]/50 dark:hover:bg-slate-800/80 border border-slate-200/70 dark:border-[#3F3F46]/70 shadow-2xs"
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {isChecked ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-400 hover:text-zinc-900 dark:hover:text-white transition-colors" />
                  )}
                </div>
                <span className="leading-relaxed flex-1">{cleanText}</span>
              </div>
            );
          })
        )}
      </div>

      {/* Instant Objection Rebuttals */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#27272A]">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
          <span className="font-semibold uppercase tracking-wider">Instant Objection Rebuttals</span>
          <span className="text-[10px]">Click pill to view talking points</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {REBUTTAL_CARDS.map((reb) => {
            const isOpen = activeRebuttalId === reb.id;
            return (
              <button
                key={reb.id}
                type="button"
                onClick={() => setActiveRebuttalId(isOpen ? null : reb.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-2 ${
                  isOpen
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs"
                    : "bg-white hover:bg-slate-50 dark:bg-[#27272A] dark:hover:bg-slate-750 border border-slate-200/90 dark:border-[#3F3F46] hover:border-zinc-900/30 dark:hover:border-slate-500 text-zinc-800 dark:text-zinc-200 shadow-2xs"
                }`}
              >
                <span>{reb.title}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded ${
                    isOpen
                      ? "bg-white/20 text-white dark:bg-zinc-900/20 dark:text-zinc-900"
                      : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-zinc-300"
                  }`}
                >
                  {reb.badge}
                </span>
              </button>
            );
          })}
        </div>

        {activeRebuttalId && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#27272A]/80 border border-slate-200/80 dark:border-[#3F3F46] space-y-2 animate-in fade-in duration-150">
            {REBUTTAL_CARDS.find((r) => r.id === activeRebuttalId)?.points.map((pt, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-zinc-800 dark:text-zinc-200">
                <span className="text-zinc-400 font-bold shrink-0">•</span>
                <span className="leading-relaxed">{pt}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
