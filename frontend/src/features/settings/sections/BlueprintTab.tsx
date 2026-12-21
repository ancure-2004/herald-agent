"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import { CheckCircle2 } from "lucide-react";

interface BlueprintTabProps {
  activeHustle: { name: string; deal_value_inr?: number };
  settingsAutonomy: "copilot" | "autopilot";
  setSettingsAutonomy: (val: "copilot" | "autopilot") => void;
  settingsQuery: string;
  setSettingsQuery: (val: string) => void;
}

export function BlueprintTab({
  activeHustle,
  settingsAutonomy,
  setSettingsAutonomy,
  settingsQuery,
  setSettingsQuery,
}: BlueprintTabProps) {
  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{activeHustle.name}</h3>
              <span className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800 rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
                Primary Engine
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Target Region: <span className="font-semibold text-slate-800 dark:text-zinc-200">Delhi NCR</span> (South Delhi, Gurugram, Noida, West Delhi)
            </p>
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-400">Target Package Value</span>
            <div className="text-sm font-bold font-mono text-zinc-900 dark:text-white">
              ₹{(activeHustle.deal_value_inr || 25000).toLocaleString()} INR
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active 7-Step Delivery Pipeline</span>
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200 text-[11px] font-medium"
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                <span>{step}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Autonomy &amp; Discovery Parameters</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Autonomy Mode (Copilot vs. Autopilot)</label>
            <Select
              value={settingsAutonomy}
              onChange={(val) => setSettingsAutonomy(val as "copilot" | "autopilot")}
              options={[
                { value: "copilot", label: "Copilot (Human Review Tray before Send)" },
                { value: "autopilot", label: "Autopilot (Auto-Dispatch within Daily Caps)" },
              ]}
              className="w-full"
              triggerClassName="!py-2.5 !px-3 font-semibold text-slate-900 dark:text-white"
            />
            <p className="text-[11px] text-slate-400">
              {settingsAutonomy === "copilot"
                ? "Outbound messages wait in Kanban Review Tray for one-click approval before sending."
                : "Autonomous dispatch runs daily within strict safety caps."}
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Default Discovery Search Query</label>
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="e.g. dental clinic in Delhi NCR"
              className="w-full bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-700 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white transition-all"
            />
            <p className="text-[11px] text-slate-400">
              Primary seed query passed to Google Places &amp; Serper Maps during refill triggers.
            </p>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Standard Package Pricing (INR)</h4>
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
