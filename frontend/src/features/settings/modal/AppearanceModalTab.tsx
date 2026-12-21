"use client";

import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";

interface AppearanceModalTabProps {
  themeMode: "light" | "dark" | "system";
  setThemeMode: (mode: "light" | "dark" | "system", e?: React.MouseEvent) => void;
  animationsEnabled: boolean;
  setAnimationsEnabled: (v: boolean) => void;
  compactDensity: boolean;
  setCompactDensity: (v: boolean) => void;
}

export function AppearanceModalTab({
  themeMode,
  setThemeMode,
  animationsEnabled,
  setAnimationsEnabled,
  compactDensity,
  setCompactDensity,
}: AppearanceModalTabProps) {
  return (
    <div className="space-y-6">
      <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-y border-slate-100 dark:border-white/[0.06] text-xs">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Interface Theme</div>
            <div className="text-slate-500 dark:text-zinc-400">Select light, dark, or system matching theme</div>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08]">
            <button type="button" onClick={(e) => setThemeMode("light", e)} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${themeMode === "light" ? "bg-white text-zinc-900 shadow-xs" : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"}`}>
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button type="button" onClick={(e) => setThemeMode("dark", e)} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${themeMode === "dark" ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs" : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"}`}>
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
            <button type="button" onClick={(e) => setThemeMode("system", e)} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${themeMode === "system" ? "bg-white text-zinc-900 dark:bg-white dark:text-zinc-900 shadow-xs" : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"}`}>
              <Monitor className="w-3.5 h-3.5" />
              <span>Auto</span>
            </button>
          </div>
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Smooth Animations</div>
            <div className="text-slate-500 dark:text-zinc-400">Enable smooth modal entrances, tab transitions, and pulsing status rings</div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={animationsEnabled}
              onChange={(e) => {
                const next = e.target.checked;
                setAnimationsEnabled(next);
                localStorage.setItem("crm_animations_enabled", String(next));
                document.documentElement.classList.toggle("reduce-motion", !next);
              }}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-slate-200 dark:bg-white/[0.12] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-zinc-900 dark:peer-checked:bg-white dark:peer-checked:after:bg-zinc-900"></div>
          </label>
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Compact Table Density</div>
            <div className="text-slate-500 dark:text-zinc-400">Reduce vertical padding on lead rows to fit more data on screen</div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={compactDensity}
              onChange={(e) => {
                const next = e.target.checked;
                setCompactDensity(next);
                localStorage.setItem("crm_compact_density", String(next));
              }}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-slate-200 dark:bg-white/[0.12] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-zinc-900 dark:peer-checked:bg-white dark:peer-checked:after:bg-zinc-900"></div>
          </label>
        </div>
      </div>
    </div>
  );
}
