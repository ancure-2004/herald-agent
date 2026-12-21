"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import { CheckCircle2 } from "lucide-react";

interface BlueprintModalTabProps {
  activeHustle: { name: string; deal_value_inr?: number } | null;
  settingsAutonomy: "copilot" | "autopilot";
  setSettingsAutonomy: (val: "copilot" | "autopilot") => void;
  settingsMinDays: number;
  setSettingsMinDays: (val: number) => void;
}

export function BlueprintModalTab({
  activeHustle,
  settingsAutonomy,
  setSettingsAutonomy,
  settingsMinDays,
  setSettingsMinDays,
}: BlueprintModalTabProps) {
  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-zinc-900/40 border border-slate-200/80 dark:border-zinc-800 space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Active 7-Step Delivery Pipeline
        </span>
        <div className="flex flex-wrap gap-1.5">
          {[
            "01 · Maps 4-Tier Discovery",
            "02 · No-Website Verification",
            "03 · Practo Research & Facts",
            "04 · Outbound Channel Check",
            "05 · 3x Theme Demos Build",
            "06 · HTTP 200 Health Audit",
            "07 · batch.json Sync",
          ].map((step, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-[11px] font-medium border border-slate-200/60 dark:border-zinc-700/60"
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
              <span>{step}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-y border-slate-100 dark:border-white/[0.06] text-xs">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Active Hustle Engine</div>
            <div className="text-slate-500 dark:text-zinc-400">{activeHustle?.name || "Dental Clinic Growth"}</div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40">
            Primary Engine
          </span>
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Target Package Value</div>
            <div className="text-slate-500 dark:text-zinc-400">Average deal value assigned to qualified prospects</div>
          </div>
          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white bg-slate-100 dark:bg-white/[0.06] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.08]">
            ₹{(activeHustle?.deal_value_inr || 25000).toLocaleString()} INR
          </span>
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Autonomy Mode</div>
            <div className="text-slate-500 dark:text-zinc-400">
              Copilot requires human confirmation; Autopilot auto-dispatches within safety limits
            </div>
          </div>
          <Select
            value={settingsAutonomy}
            onChange={(val) => setSettingsAutonomy(val as "copilot" | "autopilot")}
            options={[
              { value: "copilot", label: "Copilot (Review Tray)" },
              { value: "autopilot", label: "Autopilot (Auto-Dispatch)" },
            ]}
            className="w-56"
            triggerClassName="!py-1.5 !px-3 font-semibold text-slate-900 dark:text-white"
          />
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Minimum Stock Days</div>
            <div className="text-slate-500 dark:text-zinc-400">
              Days of verified inventory buffer before Autopilot triggers replenishment
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={14}
              value={settingsMinDays}
              onChange={(e) => setSettingsMinDays(Number(e.target.value))}
              className="w-20 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none text-right"
            />
            <span className="text-slate-400 font-mono">days</span>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Standard Deal Package Pricing (INR)
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400 font-bold">Package 01</span>
            <div className="text-xs font-bold text-slate-900 dark:text-white">Basic Modern SSR</div>
            <div className="text-sm font-mono font-bold text-zinc-900 dark:text-white">₹15,000</div>
            <div className="text-[10px] text-slate-400">Single-page fast Next.js SSR website</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60 space-y-1 ring-1 ring-zinc-900/10 dark:ring-white/10">
            <span className="text-[10px] font-mono uppercase text-indigo-500 font-bold">Package 02 · Recommended</span>
            <div className="text-xs font-bold text-slate-900 dark:text-white">Premium High-Converting</div>
            <div className="text-sm font-mono font-bold text-zinc-900 dark:text-white">₹25,000</div>
            <div className="text-[10px] text-slate-400">Full multi-page with appointment booking</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400 font-bold">Package 03</span>
            <div className="text-xs font-bold text-slate-900 dark:text-white">Multi-Clinic Network</div>
            <div className="text-sm font-mono font-bold text-zinc-900 dark:text-white">₹35,000</div>
            <div className="text-[10px] text-slate-400">Multi-branch locations &amp; doctor rosters</div>
          </div>
        </div>
      </div>
    </div>
  );
}
