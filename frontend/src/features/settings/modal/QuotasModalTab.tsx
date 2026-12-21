"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";

interface QuotasModalTabProps {
  settingsDryRun: boolean;
  setSettingsDryRun: React.Dispatch<React.SetStateAction<boolean>>;
  settingsBatchSize: number;
  setSettingsBatchSize: (val: number) => void;
  settingsWaLimit: number;
  setSettingsWaLimit: (val: number) => void;
  settingsIgLimit: number;
  setSettingsIgLimit: (val: number) => void;
  settingsEmailLimit: number;
  setSettingsEmailLimit: (val: number) => void;
}

const GUARDRAILS = [
  { title: "60-Second Outbound Idempotency Window", desc: "Locks message sending per lead ID to prevent duplicate WhatsApp or email deliveries." },
  { title: "Hinglish & Negative-Context DNC Guard", desc: 'Scans inbound replies for phrases like "mat bhejo", "band karo", "not interested" and halts outbound sequences automatically.' },
  { title: "Recorder View Debounce (?recorder=1 Exclusion)", desc: "Internal Playwright automated preview video generation runs are omitted from client telemetry intent scoring." },
];

export function QuotasModalTab({
  settingsDryRun,
  setSettingsDryRun,
  settingsBatchSize,
  setSettingsBatchSize,
  settingsWaLimit,
  setSettingsWaLimit,
  settingsIgLimit,
  setSettingsIgLimit,
  settingsEmailLimit,
  setSettingsEmailLimit,
}: QuotasModalTabProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Active Outbound Safety Guardrails</span>
        </span>
        <div className="space-y-2 text-xs">
          {GUARDRAILS.map((g) => (
            <div key={g.title} className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{g.title}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{g.desc}</div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold border border-emerald-200 dark:border-emerald-800 shrink-0">
                Active
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-y border-slate-100 dark:border-white/[0.06] text-xs">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Safety Mode</div>
            <div className="text-slate-500 dark:text-zinc-400">
              {settingsDryRun
                ? "DRY-RUN: Simulates message transmission safely without sending real messages"
                : "LIVE SEND: Dispatches real outbound messages to WhatsApp/IG"}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsDryRun((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer text-xs ${
              settingsDryRun
                ? "bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60"
                : "bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700/60"
            }`}
          >
            {settingsDryRun ? "Dry-Run Simulation" : "Live Send Active"}
          </button>
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4 flex-wrap">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Batch Size Limit</div>
            <div className="text-slate-500 dark:text-zinc-400">Maximum prospects processed per automated refill batch</div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              {[10, 15, 25, 50].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSettingsBatchSize(preset)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                    settingsBatchSize === preset
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-900 dark:border-zinc-100"
                      : "bg-slate-50 dark:bg-zinc-800/60 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-slate-400"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={5}
              max={100}
              step={5}
              value={settingsBatchSize}
              onChange={(e) => setSettingsBatchSize(Number(e.target.value))}
              className="w-16 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-2.5 py-1 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none text-right"
            />
            <span className="text-slate-400 font-mono">leads</span>
          </div>
        </div>

        {[
          { label: "WhatsApp Daily Cap", desc: "Maximum outbound WhatsApp messages per day", min: 1, max: 100, value: settingsWaLimit, set: setSettingsWaLimit, unit: "msgs/day" },
          { label: "Instagram Daily Cap", desc: "Maximum outbound direct messages on Instagram per day", min: 0, max: 100, value: settingsIgLimit, set: setSettingsIgLimit, unit: "dms/day" },
          { label: "Email Daily Cap", desc: "Maximum outbound cold email pitches per day", min: 1, max: 200, value: settingsEmailLimit, set: setSettingsEmailLimit, unit: "emails/day" },
        ].map((cap) => (
          <div key={cap.label} className="py-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5 max-w-sm">
              <div className="font-semibold text-slate-900 dark:text-white">{cap.label}</div>
              <div className="text-slate-500 dark:text-zinc-400">{cap.desc}</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={cap.min}
                max={cap.max}
                value={cap.value}
                onChange={(e) => cap.set(Number(e.target.value))}
                className="w-20 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none text-right"
              />
              <span className="text-slate-400 font-mono">{cap.unit}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
