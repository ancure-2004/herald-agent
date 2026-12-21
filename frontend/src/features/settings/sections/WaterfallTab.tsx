"use client";

import React from "react";
import { ArrowRight } from "lucide-react";

interface WaterfallTabProps {
  isDentalHustle: boolean;
  settingsIgDiscovery: boolean;
  setSettingsIgDiscovery: (val: boolean) => void;
}

const TIERS = [
  {
    badge: "Tier 01 · Primary",
    title: "Google Places API",
    desc: "Official Maps Search + No-Website Filter across Delhi NCR.",
    status: "Active · Latency ~240ms",
    arrow: true,
  },
  {
    badge: "Tier 02 · Fallback",
    title: "Serper Maps API",
    desc: "High-volume Google Maps search fallback if Places quota exhausts.",
    status: "Standby · Hot",
    arrow: true,
  },
  {
    badge: "Tier 03 · Web",
    title: "Brave Search API",
    desc: "Directory, Practo, and Justdial cross-check for contact details.",
    status: "Active · Enrichment",
    arrow: true,
  },
  {
    badge: "Tier 04 · Browser",
    title: "Playwright Maps",
    desc: "Direct headless Maps scraper for deep local verification pools.",
    status: "Active · Headless Pool",
    arrow: false,
  },
];

export function WaterfallTab({
  isDentalHustle,
  settingsIgDiscovery,
  setSettingsIgDiscovery,
}: WaterfallTabProps) {
  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Lead Discovery Waterfall Routing
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Multi-source cascade ensuring continuous verified prospect discovery without duplicate records.
            </p>
          </div>
          <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-semibold">
            Zero DB Re-Use Guarantee
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {TIERS.map((tier) => (
            <div
              key={tier.badge}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/80 dark:border-zinc-700/60 space-y-2 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="bg-slate-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-md px-2 py-0.5 text-[10px] font-mono font-semibold">
                    {tier.badge}
                  </span>
                  {tier.arrow && <ArrowRight className="w-3.5 h-3.5 text-slate-400 hidden lg:block" />}
                </div>
                <div className="font-bold text-slate-900 dark:text-white mt-2">{tier.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">{tier.desc}</div>
              </div>
              <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                {tier.status}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs flex items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
            <span>CRM Instagram Lead Discovery &amp; Research</span>
            {isDentalHustle && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-semibold">
                Disabled for Dental Clinic Hustle
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            Instagram discovery is maintained in Herald for other agency hustles, but is strictly turned OFF for Dental Clinics (which find higher conversion from verified Google Maps &amp; Practo records).
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={settingsIgDiscovery}
            disabled={isDentalHustle}
            onChange={(e) => setSettingsIgDiscovery(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-zinc-800 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-zinc-900 dark:peer-checked:bg-zinc-100 dark:peer-checked:after:bg-zinc-900 peer-disabled:opacity-40"></div>
        </label>
      </div>
    </div>
  );
}
