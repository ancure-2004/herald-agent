"use client";

import React from "react";
import {
  formatExclusionList,
  getOrCreateDeviceFingerprint,
  isDeviceExcluded,
  parseExclusionList,
  toggleDeviceExclusion,
} from "@/lib/trackingExclusion";

export interface TrackingExclusionSectionProps {
  deviceFingerprint: string;
  setDeviceFingerprint: (fingerprint: string) => void;
  excludedIpsInput: string;
  setExcludedIpsInput: (value: string) => void;
  excludedFingerprintsInput: string;
  setExcludedFingerprintsInput: (value: string) => void;
}

export function TrackingExclusionSection({
  deviceFingerprint,
  setDeviceFingerprint,
  excludedIpsInput,
  setExcludedIpsInput,
  excludedFingerprintsInput,
  setExcludedFingerprintsInput,
}: TrackingExclusionSectionProps) {
  const isCurrExcluded = isDeviceExcluded(
    parseExclusionList(excludedFingerprintsInput),
    deviceFingerprint
  );

  const handleToggleThisDevice = () => {
    const fp = deviceFingerprint || getOrCreateDeviceFingerprint();
    if (!deviceFingerprint) setDeviceFingerprint(fp);
    setExcludedFingerprintsInput(
      formatExclusionList(
        toggleDeviceExclusion(parseExclusionList(excludedFingerprintsInput), fp).list
      )
    );
  };

  return (
    <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.06] text-xs">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-0.5 max-w-sm">
          <div className="font-semibold text-slate-900 dark:text-white">Tracking Exclusion List</div>
          <div className="text-slate-500 dark:text-zinc-400">
            Ignore demo opens from internal IPs or device fingerprints. Current device:{" "}
            <code className="font-mono text-[11px]">{deviceFingerprint || "..."}</code>
          </div>
        </div>
        <button
          type="button"
          onClick={handleToggleThisDevice}
          className={`px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer text-xs shrink-0 ${
            isCurrExcluded
              ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60"
              : "bg-slate-100 dark:bg-zinc-800/60 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700"
          }`}
        >
          {isCurrExcluded ? "This device excluded" : "Exclude this device"}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1 block">
          <span className="font-semibold text-slate-700 dark:text-zinc-300">Excluded IP addresses</span>
          <textarea
            rows={2}
            value={excludedIpsInput}
            onChange={(e) => setExcludedIpsInput(e.target.value)}
            placeholder="127.0.0.1"
            className="w-full bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
          />
        </label>
        <label className="space-y-1 block">
          <span className="font-semibold text-slate-700 dark:text-zinc-300">Excluded device fingerprints</span>
          <textarea
            rows={2}
            value={excludedFingerprintsInput}
            onChange={(e) => setExcludedFingerprintsInput(e.target.value)}
            placeholder="dev_a1b2c3d4"
            className="w-full bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
          />
        </label>
      </div>
    </div>
  );
}
