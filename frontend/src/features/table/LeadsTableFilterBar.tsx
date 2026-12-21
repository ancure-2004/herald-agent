"use client";

import React from "react";
import { Filter, Search, X } from "lucide-react";
import { Select } from "@/components/ui/Select";
import { formatMonth } from "./leadsTableHelpers";

interface LeadsTableFilterBarProps {
  totalInTable: number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchExpanded: boolean;
  setSearchExpanded: (expanded: boolean) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  filtersOpen: boolean;
  setFiltersOpen: React.Dispatch<React.SetStateAction<boolean>>;
  filterPopoverRef: React.RefObject<HTMLDivElement | null>;
  filterButtonRef: React.RefObject<HTMLButtonElement | null>;
  monthFilter: string;
  setMonthFilter: (val: string) => void;
  stageFilter: string;
  setStageFilter: (val: string) => void;
  outreachFilter: "ALL" | "SENT" | "UNSENT";
  setOutreachFilter: (val: "ALL" | "SENT" | "UNSENT") => void;
  batchFilter: string;
  setBatchFilter: (val: string) => void;
  foundDateFilter: string;
  setFoundDateFilter: (val: string) => void;
  availableMonths: string[];
  stages: Array<{ id: number; slug: string; name: string }>;
  batchIds: string[];
  activeFilterCount: number;
  resetFilters: () => void;
}

export function LeadsTableFilterBar({
  totalInTable,
  searchQuery,
  setSearchQuery,
  searchExpanded,
  setSearchExpanded,
  searchInputRef,
  filtersOpen,
  setFiltersOpen,
  filterPopoverRef,
  filterButtonRef,
  monthFilter,
  setMonthFilter,
  stageFilter,
  setStageFilter,
  outreachFilter,
  setOutreachFilter,
  batchFilter,
  setBatchFilter,
  foundDateFilter,
  setFoundDateFilter,
  availableMonths,
  stages,
  batchIds,
  activeFilterCount,
  resetFilters,
}: LeadsTableFilterBarProps) {
  return (
    <div className="border-b border-slate-100 dark:border-white/[0.08] px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#18181B]">
      {/* Left Side: Section title, count badge, expandable search */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">All Leads</h3>
          <span className="bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums">
            {totalInTable}
          </span>
        </div>

        <div className="relative flex items-center">
          {searchExpanded || searchQuery ? (
            <div className="relative flex items-center w-64 sm:w-72 transition-all duration-200">
              <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onBlur={() => {
                  if (!searchQuery.trim()) setSearchExpanded(false);
                }}
                placeholder="Filter table... (Esc to clear)"
                className="w-full pl-8 pr-7 py-1.5 rounded-full text-xs bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] text-slate-900 dark:text-zinc-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchExpanded(false);
                  }}
                  className="absolute right-2 p-0.5 rounded-full hover:bg-slate-200/50 dark:hover:bg-white/[0.08] text-slate-400"
                >
                  <X className="w-3 h-3" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchExpanded(false)}
                  className="absolute right-2 text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  esc
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchExpanded(true);
                setTimeout(() => searchInputRef.current?.focus(), 50);
              }}
              title="Filter table (/)"
              className="flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-medium text-slate-600 dark:text-zinc-300 bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-zinc-400">
                Filter table
              </span>
              <kbd className="hidden sm:inline text-[9px] text-slate-400 font-mono bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.08] rounded px-1">
                /
              </kbd>
            </button>
          )}
        </div>
      </div>

      {/* Right Side: Month Dropdown + Filters Popover Button + Reset */}
      <div className="flex items-center gap-2">
        <Select
          value={monthFilter}
          onChange={(val) => setMonthFilter(val)}
          options={[
            { value: "", label: "All Months" },
            ...availableMonths.map((m) => ({
              value: m,
              label: formatMonth(m + "-01"),
            })),
          ]}
          triggerClassName="!py-1.5 !px-3 font-medium"
        />

        <div className="relative">
          <button
            ref={filterButtonRef}
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/[0.08] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filtersOpen ? "ring-2 ring-indigo-500/30" : ""
            }`}
          >
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          {filtersOpen && (
            <div
              ref={filterPopoverRef}
              className="absolute right-0 top-full mt-2 w-72 p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xl z-50 space-y-3.5 animate-in fade-in zoom-in-95 text-xs text-slate-900 dark:text-zinc-100"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#27272A]">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Filter Leads
                </span>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                    Month
                  </label>
                  <Select
                    value={monthFilter}
                    onChange={(val) => setMonthFilter(val)}
                    options={[
                      { value: "", label: "All Months" },
                      ...availableMonths.map((m) => ({
                        value: m,
                        label: formatMonth(m + "-01"),
                      })),
                    ]}
                    className="w-full"
                    triggerClassName="!py-1.5 !px-2.5 font-medium"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                    Stage / Status
                  </label>
                  <Select
                    value={stageFilter}
                    onChange={(val) => setStageFilter(val)}
                    options={[
                      { value: "", label: "All Stages" },
                      { value: "won", label: "Won Leads" },
                      { value: "lost", label: "Lost / Closed / DNC" },
                      { value: "sent", label: "Outreach Sent" },
                      { value: "unsent", label: "Outreach Unsent" },
                      ...stages.map((st) => ({
                        value: st.slug,
                        label: st.name,
                      })),
                    ]}
                    className="w-full"
                    triggerClassName="!py-1.5 !px-2.5 font-medium"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                    Outreach
                  </label>
                  <Select
                    value={outreachFilter}
                    onChange={(val) => setOutreachFilter(val as "ALL" | "SENT" | "UNSENT")}
                    options={[
                      { value: "ALL", label: "All" },
                      { value: "SENT", label: "Sent" },
                      { value: "UNSENT", label: "Unsent" },
                    ]}
                    className="w-full"
                    triggerClassName="!py-1.5 !px-2.5 font-medium"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                    Batch
                  </label>
                  <Select
                    value={batchFilter}
                    onChange={(val) => setBatchFilter(val)}
                    options={[
                      { value: "", label: "All Batches" },
                      ...batchIds.map((b) => ({
                        value: b,
                        label: b,
                      })),
                    ]}
                    className="w-full"
                    triggerClassName="!py-1.5 !px-2.5 font-medium"
                  />
                </div>

                <div className="flex flex-col gap-1 pt-1">
                  <label className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                    Specific Date
                  </label>
                  <input
                    type="date"
                    value={foundDateFilter}
                    onChange={(e) => setFoundDateFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-[#27272A] border border-slate-200 dark:border-[#3F3F46] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer transition-all"
          >
            <X className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
}
