"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import {
  ArrowUpDown,
  Eye,
  Layers,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

interface BoardToolbarProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchExpanded: boolean;
  setSearchExpanded: (expanded: boolean) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  filterPopoverOpen: boolean;
  setFilterPopoverOpen: (open: boolean) => void;
  filterMinFit: number;
  setFilterMinFit: (val: number) => void;
  filterVerifiedOnly: boolean;
  setFilterVerifiedOnly: (val: boolean) => void;
  sortPopoverOpen: boolean;
  setSortPopoverOpen: (open: boolean) => void;
  sortBy: "fit" | "intent" | "deal" | "name" | "due";
  setSortBy: (val: "fit" | "intent" | "deal" | "name" | "due") => void;
  sortOrder: "asc" | "desc";
  setSortOrder: (val: "asc" | "desc") => void;
  isAllActive: boolean;
  batchGroupingEnabled: boolean;
  setBatchGroupingEnabled: (val: boolean) => void;
  syncingBatches: boolean;
  handleSyncBatches: () => void;
  batchSize: number;
  hideEmptyStages: boolean;
  setHideEmptyStages: (val: boolean) => void;
  toggleLabel?: string;
  activeSmartView: string;
  archivedLoading: boolean;
  refreshArchivedLeads: () => void;
  totalCount: number;
}

export function BoardToolbar({
  searchQuery,
  setSearchQuery,
  searchExpanded,
  setSearchExpanded,
  searchInputRef,
  filterPopoverOpen,
  setFilterPopoverOpen,
  filterMinFit,
  setFilterMinFit,
  filterVerifiedOnly,
  setFilterVerifiedOnly,
  sortPopoverOpen,
  setSortPopoverOpen,
  sortBy,
  setSortBy,
  sortOrder,
  setSortOrder,
  isAllActive,
  batchGroupingEnabled,
  setBatchGroupingEnabled,
  syncingBatches,
  handleSyncBatches,
  batchSize,
  hideEmptyStages,
  setHideEmptyStages,
  activeSmartView,
  archivedLoading,
  refreshArchivedLeads,
  totalCount,
}: BoardToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 relative">
      <div className="flex items-center gap-2.5 flex-wrap">
        {/* Expandable Search Button */}
        {searchExpanded || searchQuery.trim().length > 0 ? (
          <div className="relative flex items-center transition-all duration-200">
            <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onBlur={() => {
                if (!searchQuery.trim()) {
                  setSearchExpanded(false);
                }
              }}
              placeholder="Filter current board..."
              className="pl-8 pr-7 py-1.5 rounded-xl text-xs bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-xs focus:outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:ring-white text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 w-52 sm:w-60 transition-all"
            />
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchExpanded(false);
              }}
              className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              title="Clear filter"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setSearchExpanded(true);
              setTimeout(() => searchInputRef.current?.focus(), 50);
            }}
            className="h-8 w-8 rounded-xl bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer transition-all"
            title="Filter current board (/)"
            aria-label="Filter board"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Interactive Filter Button & Popover */}
        <div className="relative">
          <button
            onClick={() => {
              setFilterPopoverOpen(!filterPopoverOpen);
              setSortPopoverOpen(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium shadow-xs transition-all cursor-pointer ${
              filterPopoverOpen || filterMinFit > 0 || filterVerifiedOnly
                ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900"
                : "bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filter</span>
            {(filterMinFit > 0 || filterVerifiedOnly) && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            )}
          </button>

          {filterPopoverOpen && (
            <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#3F3F46] shadow-2xl p-4 z-40 space-y-3.5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#27272A]">
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">Quick Filters</span>
                <button
                  onClick={() => {
                    setFilterMinFit(0);
                    setFilterVerifiedOnly(false);
                  }}
                  className="text-[10px] text-slate-400 hover:text-indigo-500 cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                  Minimum AI Fit Score: {filterMinFit}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="90"
                  step="10"
                  value={filterMinFit}
                  onChange={(e) => setFilterMinFit(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={filterVerifiedOnly}
                  onChange={(e) => setFilterVerifiedOnly(e.target.checked)}
                  className="rounded accent-indigo-600 cursor-pointer"
                />
                <span>Only show 2-source verified leads</span>
              </label>
            </div>
          )}
        </div>

        {/* Interactive Sort Button & CustomerGo Floating Sort Popover */}
        <div className="relative">
          <button
            onClick={() => {
              setSortPopoverOpen(!sortPopoverOpen);
              setFilterPopoverOpen(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium shadow-xs transition-all cursor-pointer ${
              sortPopoverOpen
                ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900"
                : "bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200"
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Sort</span>
          </button>

          {sortPopoverOpen && (
            <div className="absolute left-0 mt-2 w-80 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#3F3F46] shadow-2xl p-4 z-40 space-y-3.5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#27272A]">
                <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <span>Sort Options</span>
                  <span className="text-[10px] font-normal text-slate-400">(CustomerGo style)</span>
                </div>
                <button onClick={() => setSortPopoverOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 p-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-[#27272A]">
                  <div className="text-slate-400 text-xs font-mono pl-1">::</div>
                  <Select
                    value={sortBy}
                    onChange={(val) => setSortBy(val as "fit" | "intent" | "deal" | "name" | "due")}
                    options={[
                      { value: "fit", label: "AI Fit Score" },
                      { value: "intent", label: "Buyer Intent Score" },
                      { value: "deal", label: "Projected Deal Value" },
                      { value: "name", label: "Clinic / Lead Name" },
                      { value: "due", label: "Next Action Due Date" },
                    ]}
                    className="flex-1"
                    triggerClassName="!py-1 !px-2 !text-xs !bg-transparent !border-none !shadow-none font-medium"
                  />
                  <Select
                    value={sortOrder}
                    onChange={(val) => setSortOrder(val as "asc" | "desc")}
                    options={[
                      { value: "desc", label: "Desc ↓" },
                      { value: "asc", label: "Asc ↑" },
                    ]}
                    className="w-24 shrink-0"
                    triggerClassName="!py-1 !px-2 !text-xs !bg-transparent !border-none !shadow-none font-semibold text-indigo-600 dark:text-indigo-400"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Total In View Badge & Hide Empty Stages Toggle */}
      <div className="flex items-center gap-2 text-xs">
        {isAllActive && (
          <>
            <button
              onClick={() => setBatchGroupingEnabled(!batchGroupingEnabled)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium shadow-xs transition-all cursor-pointer ${
                batchGroupingEnabled
                  ? "bg-zinc-900 text-white border-zinc-900 shadow-sm dark:bg-white dark:text-zinc-900"
                  : "bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200"
              }`}
              title="Toggle batch grouping for early volume stages"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{batchGroupingEnabled ? "Mode: Hybrid Batches" : "Mode: All Individual Cards"}</span>
            </button>

            <button
              onClick={handleSyncBatches}
              disabled={syncingBatches}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium shadow-xs transition-all cursor-pointer bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200 disabled:opacity-50 disabled:cursor-wait"
              title="Assign unbatched leads into batches"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingBatches ? "animate-spin" : ""}`} />
              <span>{syncingBatches ? "Syncing…" : `Sync Batches (${batchSize}/batch)`}</span>
            </button>
          </>
        )}

        {isAllActive && (
          <button
            onClick={() => setHideEmptyStages(!hideEmptyStages)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium shadow-xs transition-all cursor-pointer ${
              hideEmptyStages
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 border-zinc-900 shadow-xs"
                : "bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200"
            }`}
            title={hideEmptyStages ? "Empty stages collapsed. Click to show all." : "Showing all stages. Click to hide empty."}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{hideEmptyStages ? "Hide Empty Stages" : "Show All Stages"}</span>
          </button>
        )}

        {!isAllActive && (activeSmartView === "archived" || activeSmartView === "archived_dnc") && (
          <button
            onClick={refreshArchivedLeads}
            disabled={archivedLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium shadow-xs transition-all cursor-pointer bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200 disabled:opacity-50 disabled:cursor-wait"
            title="Refresh archived leads"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${archivedLoading ? "animate-spin" : ""}`} />
            <span>{archivedLoading ? "Refreshing…" : "Refresh"}</span>
          </button>
        )}

        <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 pl-1">
          {totalCount} clinics
        </span>
      </div>
    </div>
  );
}
