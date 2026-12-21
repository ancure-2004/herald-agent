"use client";

import React from "react";
import {
  Search,
  X,
  Clock,
  CornerDownLeft,
  ChevronRight,
  MapPin,
} from "lucide-react";
import type { Lead } from "@/types";
import type {
  SearchFilterType,
  SelectableItem,
  SettingsSectionIndex,
} from "./commandPaletteConfig";

export interface CommandPaletteAction {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  category: "actions";
  shortcut: string;
  badge: string;
  run: () => void;
}

interface CommandPaletteResultsProps {
  listContainerRef: React.RefObject<HTMLDivElement | null>;
  cmdSearchQuery: string;
  activeFilter: SearchFilterType;
  recentSearches: string[];
  filteredLeads: Lead[];
  filteredSettings: SettingsSectionIndex[];
  filteredActions: CommandPaletteAction[];
  selectableItems: SelectableItem[];
  selectedIndex: number;
  setCmdSearchQuery: (q: string) => void;
  setSelectedIndex: (i: number) => void;
  removeRecentSearch: (item: string, e: React.MouseEvent) => void;
  executeSelection: (item: SelectableItem) => void;
}

export function CommandPaletteResults({
  listContainerRef,
  cmdSearchQuery,
  activeFilter,
  recentSearches,
  filteredLeads,
  filteredSettings,
  filteredActions,
  selectableItems,
  selectedIndex,
  setCmdSearchQuery,
  setSelectedIndex,
  removeRecentSearch,
  executeSelection,
}: CommandPaletteResultsProps) {
  return (
    <div
      ref={listContainerRef}
      className="p-3.5 max-h-[460px] overflow-y-auto space-y-4 text-xs"
    >
      {/* 1. Recent Searches */}
      {!cmdSearchQuery.trim() && activeFilter === "all" && recentSearches.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 px-1.5 flex items-center gap-1.5">
            <Clock className="w-3 h-3 text-slate-400" />
            <span>Recent Searches</span>
          </div>
          <div className="flex flex-wrap gap-1.5 px-1">
            {recentSearches.map((item) => (
              <div
                key={item}
                onClick={() => {
                  setCmdSearchQuery(item);
                  setSelectedIndex(0);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors border border-slate-200/60 dark:border-white/[0.06] group"
              >
                <span>{item}</span>
                <button
                  type="button"
                  onClick={(e) => removeRecentSearch(item, e)}
                  className="text-slate-400 hover:text-rose-500 p-0.5 rounded-full"
                  title="Remove from history"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Clinics & Leads Section */}
      {filteredLeads.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 px-1.5 flex items-center justify-between">
            <span>Clinics &amp; Leads</span>
            <span className="font-mono text-slate-500">{filteredLeads.length} matches</span>
          </div>
          <div className="space-y-1">
            {filteredLeads.map((lead) => {
              const itemIndex = selectableItems.findIndex((s) => s.id === `lead-${lead.id}`);
              const isSelected = selectedIndex === itemIndex;
              return (
                <div
                  key={lead.id}
                  data-selected={isSelected}
                  onClick={() => executeSelection({ type: "lead", id: `lead-${lead.id}`, label: lead.name, item: lead })}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                    isSelected
                      ? "bg-slate-100 dark:bg-white/[0.08] border-slate-300 dark:border-white/20 shadow-xs"
                      : "border-transparent hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center font-bold text-xs shrink-0">
                      {lead.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {lead.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 truncate">
                        <span className="font-medium text-slate-700 dark:text-zinc-300">
                          {lead.doctor_name || "Doctor"}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-0.5 truncate">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          {lead.locality || lead.city || "Delhi NCR"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 font-bold">
                      ₹{(lead.deal_value_inr || 25000).toLocaleString()}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300 font-semibold">
                      Fit {lead.fit_score || 0}%
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Settings Sections Search */}
      {filteredSettings.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 px-1.5 flex items-center justify-between">
            <span>Settings Sections &amp; Controls</span>
            <span className="font-mono text-slate-500">{filteredSettings.length} sections</span>
          </div>
          <div className="space-y-1">
            {filteredSettings.map((set) => {
              const itemIndex = selectableItems.findIndex((s) => s.id === `set-${set.id}`);
              const isSelected = selectedIndex === itemIndex;
              const Icon = set.icon;
              return (
                <div
                  key={set.id}
                  data-selected={isSelected}
                  onClick={() => executeSelection({ type: "setting", id: `set-${set.id}`, label: set.title, item: set })}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                    isSelected
                      ? "bg-slate-100 dark:bg-white/[0.08] border-slate-300 dark:border-white/20 shadow-xs"
                      : "border-transparent hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800/40 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-2">
                        <span>{set.title}</span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300 font-mono">
                          {set.tabLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {set.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
                    <span className="text-[10px] font-mono font-medium hidden sm:inline">Jump to</span>
                    <CornerDownLeft className="w-3.5 h-3.5" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Quick Actions Grid */}
      {filteredActions.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 px-1.5 flex items-center justify-between">
            <span>Quick Actions &amp; Navigation</span>
            <span className="font-mono text-slate-500">{filteredActions.length} actions</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {filteredActions.map((action) => {
              const itemIndex = selectableItems.findIndex((s) => s.id === `act-${action.id}`);
              const isSelected = selectedIndex === itemIndex;
              const Icon = action.icon;
              return (
                <div
                  key={action.id}
                  data-selected={isSelected}
                  onClick={() => executeSelection({ type: "action", id: `act-${action.id}`, label: action.title, item: action })}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                    isSelected
                      ? "bg-slate-100 dark:bg-white/[0.08] border-slate-300 dark:border-white/20 shadow-xs"
                      : "bg-slate-50/60 hover:bg-slate-100/80 dark:bg-white/[0.02] dark:hover:bg-white/[0.05] border-slate-200/60 dark:border-white/[0.06]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {action.title}
                      </div>
                      <div className="text-[10px] text-slate-400 dark:text-zinc-500 truncate">
                        {action.subtitle}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {action.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-white/[0.08] font-mono text-[10px] font-bold">
                        {action.shortcut}
                      </kbd>
                    )}
                    <CornerDownLeft className="w-3 h-3 text-slate-400" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Zero Results State */}
      {selectableItems.length === 0 && (
        <div className="py-12 text-center space-y-2">
          <Search className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-slate-700 dark:text-zinc-300">
            No matches found
          </div>
          <div className="text-xs text-slate-400 max-w-sm mx-auto">
            No results for &quot;{cmdSearchQuery}&quot; in{" "}
            <span className="font-semibold text-slate-600 dark:text-zinc-300">{activeFilter}</span>. Try switching filter chips or searching settings terms like &quot;quotas&quot; or &quot;mcp&quot;.
          </div>
        </div>
      )}
    </div>
  );
}
