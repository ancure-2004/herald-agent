"use client";

import React from "react";
import { ArrowRight } from "lucide-react";

interface WaterfallModalTabProps {
  settingsQuery: string;
  setSettingsQuery: (val: string) => void;
  isDentalHustle: boolean;
  settingsIgDiscovery: boolean;
  setSettingsIgDiscovery: (val: boolean) => void;
}

const TIERS = [
  { badge: "Tier 01 · Primary", title: "Google Places API", desc: "Official Maps Search + No-Website Filter across Delhi NCR.", status: "Active · Latency ~240ms", arrow: true },
  { badge: "Tier 02 · Fallback", title: "Serper Maps API", desc: "High-volume Google Maps search fallback if Places quota exhausts.", status: "Standby · Hot", arrow: true },
  { badge: "Tier 03 · Web", title: "Brave Search API", desc: "Directory, Practo, and Justdial cross-check for contact details.", status: "Active · Enrichment", arrow: true },
  { badge: "Tier 04 · Browser", title: "Playwright Maps", desc: "Direct headless Maps scraper for deep local verification pools.", status: "Active · Headless Pool", arrow: false },
];

export function WaterfallModalTab({
  settingsQuery,
  setSettingsQuery,
  isDentalHustle,
  settingsIgDiscovery,
  setSettingsIgDiscovery,
}: WaterfallModalTabProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Waterfall Cascade Routing</span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-semibold">
            Zero DB Re-Use Guarantee
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {TIERS.map((tier) => (
            <div key={tier.badge} className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/80 dark:border-zinc-700/60 space-y-2 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="bg-slate-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-md px-2 py-0.5 text-[10px] font-mono font-semibold">{tier.badge}</span>
                  {tier.arrow && <ArrowRight className="w-3.5 h-3.5 text-slate-400 hidden lg:block" />}
                </div>
                <div className="font-bold text-slate-900 dark:text-white mt-2">{tier.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">{tier.desc}</div>
              </div>
              <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">{tier.status}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-y border-slate-100 dark:border-white/[0.06] text-xs">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Discovery Query Seed</div>
            <div className="text-slate-500 dark:text-zinc-400">Base search query dispatched to Google Places &amp; Serper</div>
          </div>
          <input
            type="text"
            value={settingsQuery}
            onChange={(e) => setSettingsQuery(e.target.value)}
            placeholder="e.g. dental clinic in South Delhi"
            className="w-64 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
          />
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Instagram Channel Discovery</span>
              {isDentalHustle && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-semibold">
                  Disabled for Dental
                </span>
              )}
            </div>
            <div className="text-slate-500 dark:text-zinc-400">
              {isDentalHustle
                ? "Disabled for Dental Clinics (Maps & Practo deliver higher conversion)."
                : "Scrape Instagram business profiles as secondary contact channel"}
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={settingsIgDiscovery}
              disabled={isDentalHustle}
              onChange={(e) => setSettingsIgDiscovery(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-slate-200 dark:bg-white/[0.12] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-zinc-900 dark:peer-checked:bg-white dark:peer-checked:after:bg-zinc-900 peer-disabled:opacity-40"></div>
          </label>
        </div>
      </div>
    </div>
  );
}
