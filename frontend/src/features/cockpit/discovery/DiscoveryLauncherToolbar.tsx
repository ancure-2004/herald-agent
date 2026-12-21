"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import { Sparkles, Compass, Loader2, FlaskConical, Square } from "lucide-react";
import { DELHI_NCR_PRESETS } from "./discoveryHelpers";

interface DiscoveryLauncherToolbarProps {
  discoveryLocality: string;
  setDiscoveryLocality: (v: string) => void;
  isTestingMode: boolean;
  setIsTestingMode: React.Dispatch<React.SetStateAction<boolean>>;
  isDiscovering: boolean;
  isStopping: boolean;
  handleStopDiscovery: () => void;
  handleStartDiscovery: () => void;
}

export const DiscoveryLauncherToolbar: React.FC<DiscoveryLauncherToolbarProps> = ({
  discoveryLocality,
  setDiscoveryLocality,
  isTestingMode,
  setIsTestingMode,
  isDiscovering,
  isStopping,
  handleStopDiscovery,
  handleStartDiscovery,
}) => (
  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-transparent border-none shadow-none p-0">
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 shadow-xs">
        <Compass className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
        <input
          type="text"
          list="delhi-ncr-presets"
          value={discoveryLocality}
          onChange={(e) => setDiscoveryLocality(e.target.value)}
          placeholder="Type custom locality..."
          className="w-36 sm:w-44 bg-transparent text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none font-sans"
        />
      </div>

      <Select
        value={DELHI_NCR_PRESETS.includes(discoveryLocality) ? discoveryLocality : "custom"}
        onChange={(val) => {
          if (val !== "custom") {
            setDiscoveryLocality(val.split(" (")[0]);
          }
        }}
        placeholder="Presets Dropdown..."
        options={[
          { value: "custom", label: "Presets Dropdown...", disabled: true },
          ...DELHI_NCR_PRESETS.map((p) => ({ value: p, label: p })),
        ]}
        title="Pick a Delhi NCR micro-locality preset"
        triggerClassName="!py-1.5 !px-3 font-sans"
      />

      <datalist id="delhi-ncr-presets">
        {DELHI_NCR_PRESETS.map((p) => (
          <option key={p} value={p.split(" (")[0]} />
        ))}
      </datalist>
    </div>

    <div className="flex items-center gap-2 justify-end">
      <button
        type="button"
        onClick={() => setIsTestingMode((prev) => !prev)}
        className={`px-3 py-1.5 rounded-xl text-xs font-mono font-medium flex items-center gap-1.5 transition-all cursor-pointer border shadow-xs ${
          isTestingMode
            ? "bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30 font-bold"
            : "bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800 hover:text-slate-900 dark:hover:text-white"
        }`}
        title="Toggle Testing Mode (isolates leads as is_test=true)"
      >
        <FlaskConical className={`w-3.5 h-3.5 ${isTestingMode ? "text-amber-500" : "text-slate-400"}`} />
        <span>Test Mode:</span>
        <span className="font-bold">{isTestingMode ? "ON" : "OFF"}</span>
      </button>

      {isDiscovering ? (
        <button
          type="button"
          onClick={handleStopDiscovery}
          disabled={isStopping}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer shrink-0"
          title="Stop discovery run immediately without losing staged leads"
        >
          {isStopping ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Halting Discovery...</span>
            </>
          ) : (
            <>
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Discovery</span>
            </>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleStartDiscovery}
          className="bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 rounded-xl px-4 py-2 text-xs font-semibold shadow-xs flex items-center gap-2 transition-all cursor-pointer shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
          <span>Start Lead Discovery</span>
        </button>
      )}
    </div>
  </div>
);
