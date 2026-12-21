"use client";

import React from "react";
import { Sparkles, Database, MapPin } from "lucide-react";

interface DiscoveryFunnelBentoProps {
  funnelRawScanned: number;
  funnelUniqueNoSite: number;
  funnelMobileVerified: number;
  funnelStaged: number;
  funnelUniquePct: number;
  funnelMobilePct: number;
  funnelStagedPct: number;
  funnelAnimStep: number;
  discoveredTodayCount: number;
  stagedCount: number;
  discoveryLocality: string;
  leadsCount: number;
  stagedMobileVerifiedCount: number;
  highIntentCount: number;
  needsWebsiteCount: number;
  droppedCount: number;
}

export const DiscoveryFunnelBento: React.FC<DiscoveryFunnelBentoProps> = ({
  funnelRawScanned,
  funnelUniqueNoSite,
  funnelMobileVerified,
  funnelStaged,
  funnelUniquePct,
  funnelMobilePct,
  funnelStagedPct,
  funnelAnimStep,
  discoveredTodayCount,
  stagedCount,
  discoveryLocality,
  leadsCount,
  stagedMobileVerifiedCount,
  highIntentCount,
  needsWebsiteCount,
  droppedCount,
}) => {
  return (
    <div className="grid grid-cols-12 gap-4">
      {/* Left Card: Discovery Conversion Funnel (col-span-12 lg:col-span-7) */}
      <div className="col-span-12 lg:col-span-7 bg-zinc-900 text-white rounded-2xl p-5 border border-zinc-800 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-2xl font-bold font-mono tracking-tight text-white flex items-baseline gap-2">
                <span>{funnelStagedPct}%</span>
                <span className="text-sm font-sans font-medium text-zinc-400">Discovery Yield</span>
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">
                Latest run: <span className="text-zinc-200 font-medium">{funnelStaged}</span> staged from <span className="text-zinc-200 font-medium">{funnelRawScanned}</span> scanned
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              <span>+{discoveredTodayCount} Discovered Today</span>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-zinc-800/80">
            <div className="grid grid-cols-4 divide-x divide-zinc-800/80">
              <div className={`text-center px-2 transition-all duration-300 ${funnelAnimStep >= 1 ? "opacity-100 translate-y-0" : "opacity-30 translate-y-1"}`}>
                <div className="text-base font-bold font-mono text-zinc-100 tabular-nums">{funnelRawScanned}</div>
              </div>
              <div className={`text-center px-2 transition-all duration-300 delay-100 ${funnelAnimStep >= 2 ? "opacity-100 translate-y-0" : "opacity-30 translate-y-1"}`}>
                <div className="text-base font-bold font-mono text-zinc-100 tabular-nums">{funnelUniqueNoSite}</div>
              </div>
              <div className={`text-center px-2 transition-all duration-300 delay-200 ${funnelAnimStep >= 3 ? "opacity-100 translate-y-0" : "opacity-30 translate-y-1"}`}>
                <div className="text-base font-bold font-mono text-zinc-100 tabular-nums">{funnelMobileVerified}</div>
              </div>
              <div className={`text-center px-2 transition-all duration-300 delay-300 ${funnelAnimStep >= 4 ? "opacity-100 translate-y-0" : "opacity-30 translate-y-1"}`}>
                <div className="text-base font-bold font-mono text-emerald-400 tabular-nums">{funnelStaged}</div>
              </div>
            </div>

            <div className="relative w-full h-16 my-2">
              <svg
                className="w-full h-full overflow-visible"
                viewBox="0 0 400 64"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="funnelFlowGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="rgba(255, 255, 255, 0.22)" />
                    <stop offset="35%" stopColor="rgba(255, 255, 255, 0.14)" />
                    <stop offset="70%" stopColor="rgba(255, 255, 255, 0.08)" />
                    <stop offset="100%" stopColor="rgba(255, 255, 255, 0.04)" />
                  </linearGradient>
                </defs>
                <path
                  d="M 0 4 C 50 4, 50 12, 100 12 C 150 12, 150 18, 200 18 C 250 18, 250 23, 300 23 C 350 23, 350 25, 400 25 L 400 39 C 350 39, 350 41, 300 41 C 250 41, 250 46, 200 46 C 150 46, 150 52, 100 52 C 50 52, 50 60, 0 60 Z"
                  fill="url(#funnelFlowGradient)"
                  stroke="rgba(255, 255, 255, 0.12)"
                  strokeWidth="1"
                />
              </svg>

              <div className="absolute inset-0 grid grid-cols-4 pointer-events-none items-center">
                <div className={`flex justify-center transition-all duration-300 ${funnelAnimStep >= 1 ? "opacity-100 scale-100" : "opacity-40 scale-95"}`}>
                  <span className="bg-white text-zinc-900 font-bold text-[11px] px-2.5 py-0.5 rounded-full shadow-sm font-mono tabular-nums">
                    {funnelRawScanned > 0 ? "100%" : "0%"}
                  </span>
                </div>
                <div className={`flex justify-center transition-all duration-300 delay-100 ${funnelAnimStep >= 2 ? "opacity-100 scale-100" : "opacity-40 scale-95"}`}>
                  <span className="bg-white text-zinc-900 font-bold text-[11px] px-2.5 py-0.5 rounded-full shadow-sm font-mono tabular-nums">
                    {funnelUniquePct}%
                  </span>
                </div>
                <div className={`flex justify-center transition-all duration-300 delay-200 ${funnelAnimStep >= 3 ? "opacity-100 scale-100" : "opacity-40 scale-95"}`}>
                  <span className="bg-white text-zinc-900 font-bold text-[11px] px-2.5 py-0.5 rounded-full shadow-sm font-mono tabular-nums">
                    {funnelMobilePct}%
                  </span>
                </div>
                <div className={`flex justify-center transition-all duration-300 delay-300 ${funnelAnimStep >= 4 ? "opacity-100 scale-100" : "opacity-40 scale-95"}`}>
                  <span className="bg-emerald-400 text-zinc-950 font-bold text-[11px] px-2.5 py-0.5 rounded-full shadow-sm font-mono tabular-nums">
                    {funnelStagedPct}%
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 divide-x divide-zinc-800/80">
              <div className="text-center px-1">
                <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Raw Scanned</div>
              </div>
              <div className="text-center px-1">
                <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Unique &amp; No Site</div>
              </div>
              <div className="text-center px-1">
                <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Mobile Verified</div>
              </div>
              <div className="text-center px-1">
                <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Staged</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Card: Buffer Capacity & Drop Reasons Breakdown (col-span-12 lg:col-span-5) */}
      <div className="col-span-12 lg:col-span-5 bg-white dark:bg-zinc-900 rounded-2xl p-5 border border-slate-200/80 dark:border-zinc-800 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-zinc-400 font-semibold flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                <span>Staged Buffer Capacity</span>
              </div>
              <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white tabular-nums mt-0.5 flex items-baseline gap-1.5">
                <span>{stagedCount}</span>
                <span className="text-xs font-normal text-slate-400 dark:text-zinc-500">/ 210</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                {210 - stagedCount > 0 ? `${210 - stagedCount} slots open` : "Buffer full (210/210)"}
              </div>
            </div>

            <div className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700/60 flex items-center gap-1.5 shrink-0">
              <MapPin className="w-3 h-3 text-sky-500" />
              <span className="font-semibold truncate max-w-[130px]">{discoveryLocality || "Delhi NCR"}</span>
            </div>
          </div>

          <div className="w-full bg-slate-100 dark:bg-zinc-800 h-2 rounded-full overflow-hidden my-3">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                stagedCount >= 210 ? "bg-amber-500" : "bg-zinc-900 dark:bg-white"
              }`}
              style={{ width: `${Math.min(100, Math.round((stagedCount / 210) * 100))}%` }}
            />
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between py-0.5">
              <span className="text-slate-600 dark:text-zinc-400 shrink-0 font-medium">Mobile Verified</span>
              <div className="flex-1 border-b border-dotted border-slate-300 dark:border-zinc-700 mx-2.5 mb-1" />
              <span className="font-mono font-medium text-slate-900 dark:text-zinc-100 shrink-0">
                {stagedMobileVerifiedCount} <span className="text-slate-400 dark:text-zinc-500">({Math.round((stagedMobileVerifiedCount / Math.max(leadsCount, 1)) * 100)}%)</span>
              </span>
            </div>

            <div className="flex items-center justify-between py-0.5">
              <span className="text-slate-600 dark:text-zinc-400 shrink-0 font-medium">High Intent / 85%+ Fit</span>
              <div className="flex-1 border-b border-dotted border-slate-300 dark:border-zinc-700 mx-2.5 mb-1" />
              <span className="font-mono font-medium text-slate-900 dark:text-zinc-100 shrink-0">
                {highIntentCount} <span className="text-slate-400 dark:text-zinc-500">({Math.round((highIntentCount / Math.max(leadsCount, 1)) * 100)}%)</span>
              </span>
            </div>

            <div className="flex items-center justify-between py-0.5">
              <span className="text-slate-600 dark:text-zinc-400 shrink-0 font-medium">Needs Website Check</span>
              <div className="flex-1 border-b border-dotted border-slate-300 dark:border-zinc-700 mx-2.5 mb-1" />
              <span className="font-mono font-medium text-slate-900 dark:text-zinc-100 shrink-0">
                {needsWebsiteCount} <span className="text-slate-400 dark:text-zinc-500">({Math.round((needsWebsiteCount / Math.max(leadsCount, 1)) * 100)}%)</span>
              </span>
            </div>

            <div className="flex items-center justify-between py-0.5">
              <span className="text-slate-600 dark:text-zinc-400 shrink-0 font-medium">Last Run Filtered</span>
              <div className="flex-1 border-b border-dotted border-slate-300 dark:border-zinc-700 mx-2.5 mb-1" />
              <span className="font-mono font-medium text-amber-600 dark:text-amber-400 shrink-0">
                {droppedCount} <span className="text-slate-400 dark:text-zinc-500 text-[11px]">(site/landline/dupe)</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
