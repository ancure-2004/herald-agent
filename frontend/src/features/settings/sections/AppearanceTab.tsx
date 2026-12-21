"use client";

import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";

interface AppearanceTabProps {
  themeMode: "light" | "dark" | "system";
  setThemeMode: (mode: "light" | "dark" | "system", e?: React.MouseEvent) => void;
  animationsEnabled: boolean;
  handleToggleAnimations: () => void;
  compactDensity: boolean;
  handleToggleDensity: () => void;
  autoExpandConsoles: boolean;
  handleToggleAutoExpand: () => void;
}

export function AppearanceTab({
  themeMode,
  setThemeMode,
  animationsEnabled,
  handleToggleAnimations,
  compactDensity,
  handleToggleDensity,
  autoExpandConsoles,
  handleToggleAutoExpand,
}: AppearanceTabProps) {
  const themeCards: Array<{
    id: "light" | "dark" | "system";
    title: string;
    desc: string;
    icon: React.ElementType;
    iconClass: string;
  }> = [
    { id: "light", title: "Light Mode", desc: "Clean high-contrast daytime palette", icon: Sun, iconClass: "bg-amber-50 text-amber-600" },
    { id: "dark", title: "Dark Mode", desc: "Deep charcoal & zinc cockpit mode", icon: Moon, iconClass: "bg-zinc-900 text-white" },
    { id: "system", title: "System Sync", desc: "Matches OS color scheme preference", icon: Monitor, iconClass: "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300" },
  ];

  const toggles = [
    {
      title: "Enable Smooth UI Animations & Transitions",
      desc: "Controls micro-interactions, modal slide-ins, and bezier graph port rendering.",
      checked: animationsEnabled,
      onChange: handleToggleAnimations,
    },
    {
      title: "Compact Table & Card Density",
      desc: "Tightens padding in Kanban cards and Leads table to display more rows above the fold.",
      checked: compactDensity,
      onChange: handleToggleDensity,
    },
    {
      title: "Auto-Expand Execution Consoles on Run",
      desc: "Automatically expand the live stream terminal whenever Scout, Auditor, or Closer runs start.",
      checked: autoExpandConsoles,
      onChange: handleToggleAutoExpand,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Theme &amp; Color Scheme</h3>
          <p className="text-[11px] text-slate-400 mt-0.5">Select your preferred visual theme for the CRM dashboard and cockpit consoles.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {themeCards.map((card) => {
            const Icon = card.icon;
            const active = themeMode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={(e) => setThemeMode(card.id, e)}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2.5 ${active ? "ring-2 ring-zinc-900 dark:ring-zinc-100 border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800/80" : "border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900"}`}
              >
                <div className="flex items-center justify-between">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.iconClass}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  {active && <span className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-white" />}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{card.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{card.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Motion &amp; Interface Preferences</h3>
        <div className="space-y-3 pt-1">
          {toggles.map((t, idx) => (
            <div key={t.title} className={`flex items-center justify-between gap-4 py-2 ${idx < toggles.length - 1 ? "border-b border-slate-100 dark:border-zinc-800/80" : ""}`}>
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{t.desc}</div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input type="checkbox" checked={t.checked} onChange={t.onChange} className="sr-only peer" />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-zinc-800 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-zinc-900 dark:peer-checked:bg-zinc-100 dark:peer-checked:after:bg-zinc-900"></div>
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
