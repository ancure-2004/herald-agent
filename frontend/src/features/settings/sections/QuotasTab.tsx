"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";

interface QuotasTabProps {
  settingsDryRun: boolean;
  settingsBatchSize: number;
  setSettingsBatchSize: (val: number) => void;
  settingsMinDays: number;
  setSettingsMinDays: (val: number) => void;
  settingsWaLimit: number;
  setSettingsWaLimit: (val: number) => void;
  settingsIgLimit: number;
  setSettingsIgLimit: (val: number) => void;
  settingsEmailLimit: number;
  setSettingsEmailLimit: (val: number) => void;
  persistQuickSetting: (patch: { dry_run?: boolean; batch_size?: number }) => void;
}

const GUARDRAILS = [
  {
    title: "60-Second Outbound Idempotency Window",
    desc: "Locks message sending per lead ID to prevent duplicate WhatsApp or email deliveries.",
  },
  {
    title: "Hinglish & Negative-Context DNC Guard",
    desc: 'Scans inbound replies for phrases like "mat bhejo", "band karo", "not interested" and halts outbound sequences automatically.',
  },
  {
    title: "Recorder View Debounce (?recorder=1 Exclusion)",
    desc: "Internal Playwright automated preview video generation runs are omitted from client telemetry intent scoring.",
  },
];

export function QuotasTab({
  settingsDryRun,
  settingsBatchSize,
  setSettingsBatchSize,
  settingsMinDays,
  setSettingsMinDays,
  settingsWaLimit,
  setSettingsWaLimit,
  settingsIgLimit,
  setSettingsIgLimit,
  settingsEmailLimit,
  setSettingsEmailLimit,
  persistQuickSetting,
}: QuotasTabProps) {
  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Outreach Execution Safety Mode (Dry-Run vs Live)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Controls whether Outreach runs in Dry-Run safe simulation mode or Live dispatch. Persisted permanently in database.
            </p>
          </div>
          <button
            type="button"
            onClick={() => persistQuickSetting({ dry_run: !settingsDryRun })}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer shadow-xs ${
              settingsDryRun
                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800 font-bold"
            }`}
            title="Click to toggle between DRY-RUN and LIVE SEND"
          >
            <span className={`w-2 h-2 rounded-full ${settingsDryRun ? "bg-amber-500" : "bg-rose-500 animate-pulse"}`} />
            <span>{settingsDryRun ? "Mode: DRY-RUN (Safe Simulation)" : "Mode: LIVE SEND (Real Dispatch)"}</span>
          </button>
        </div>
        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
          {settingsDryRun
            ? "Safe Mode active: All closer agent runs will preview and validate outreach without sending real WhatsApp messages, DMs, or emails."
            : "Live Mode active: Real external communications will be dispatched through connected accounts."}
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Pipeline &amp; Outreach Batch Size
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Number of leads processed together in discovery runs, factory batches, and daily outreach.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[10, 15, 25, 50].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => persistQuickSetting({ batch_size: preset })}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer ${
                  settingsBatchSize === preset
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-900 dark:border-zinc-100"
                    : "bg-slate-50 dark:bg-zinc-800/60 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-slate-400"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 pt-1">
          <input
            type="number"
            min={5}
            max={100}
            value={settingsBatchSize}
            onChange={(e) => setSettingsBatchSize(Number(e.target.value))}
            className="w-32 bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-700 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl px-3 py-2 font-mono text-xs text-slate-900 dark:text-white transition-all"
          />
          <span className="text-xs text-slate-400">leads per batch run</span>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
          Daily Channel Limits &amp; Buffer Safety
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            { label: "Min Buffer Days", min: 1, max: 14, value: settingsMinDays, set: setSettingsMinDays, hint: "Days of leads in reserve" },
            { label: "Daily WhatsApp Cap", min: 1, max: 100, value: settingsWaLimit, set: setSettingsWaLimit, hint: "Max sends / 24 hours" },
            { label: "Daily Instagram Cap", min: 0, max: 100, value: settingsIgLimit, set: setSettingsIgLimit, hint: "Max DMs / 24 hours" },
            { label: "Daily Email Cap", min: 1, max: 200, value: settingsEmailLimit, set: setSettingsEmailLimit, hint: "Max cold pitches / day" },
          ].map((item) => (
            <div key={item.label} className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60 space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{item.label}</label>
              <input
                type="number"
                min={item.min}
                max={item.max}
                value={item.value}
                onChange={(e) => item.set(Number(e.target.value))}
                className="w-full bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
              />
              <span className="text-[10px] text-slate-400">{item.hint}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>Active Outbound Safety Guardrails</span>
        </h3>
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
    </div>
  );
}
