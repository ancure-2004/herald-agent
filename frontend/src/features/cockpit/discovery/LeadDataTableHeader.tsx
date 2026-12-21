"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import { Search, RotateCcw, X, Calendar } from "lucide-react";
import type { FilterView } from "./LeadDataTable";

interface LeadDataTableHeaderProps {
  countDisplay: number;
  activeFilter: FilterView;
  onFilterChange?: (filter: FilterView) => void;
  dateFilter: string;
  onDateFilterChange?: (date: string) => void;
  availableDates: { date: string; count: number }[];
  formatGroupDate: (dateKey: string) => string;
  searchQuery: string;
  onSearchChange?: (query: string) => void;
  isSearchExpanded: boolean;
  setIsSearchExpanded: (expanded: boolean) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onRefresh?: () => void;
  isLoading: boolean;
}

export const LeadDataTableHeader: React.FC<LeadDataTableHeaderProps> = ({
  countDisplay,
  activeFilter,
  onFilterChange,
  dateFilter,
  onDateFilterChange,
  availableDates,
  formatGroupDate,
  searchQuery,
  onSearchChange,
  isSearchExpanded,
  setIsSearchExpanded,
  searchInputRef,
  onRefresh,
  isLoading,
}) => {
  return (
    <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#18181B]">
      {/* Left Side: Segmented Filter Tabs */}
      {onFilterChange && (
        <div className="bg-slate-100/80 dark:bg-zinc-800/80 p-1 rounded-xl flex flex-wrap items-center gap-1 select-none">
          <button
            type="button"
            onClick={() => onFilterChange("all")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeFilter === "all"
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs"
                : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            All Leads ({countDisplay})
          </button>

          <button
            type="button"
            onClick={() => onFilterChange("needs-verification")}
            className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
              activeFilter === "needs-verification"
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs font-semibold"
                : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-medium"
            }`}
          >
            Needs Verification
          </button>

          <button
            type="button"
            onClick={() => onFilterChange("high-intent")}
            className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
              activeFilter === "high-intent"
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs font-semibold"
                : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-medium"
            }`}
          >
            High Intent
          </button>

          <button
            type="button"
            onClick={() => onFilterChange("ready-for-demo")}
            className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
              activeFilter === "ready-for-demo"
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs font-semibold"
                : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-medium"
            }`}
          >
            Ready for Demo
          </button>
        </div>
      )}

      {/* Right Side: Expandable Search Pill + Refresh Button */}
      <div className="flex items-center gap-2 ml-auto">
        {onSearchChange && (
          <div
            className={`relative flex items-center transition-all duration-200 ease-in-out ${
              isSearchExpanded || searchQuery ? "w-48 sm:w-64" : "w-9"
            }`}
          >
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onFocus={() => setIsSearchExpanded(true)}
              onBlur={() => {
                if (!searchQuery) setIsSearchExpanded(false);
              }}
              placeholder="Search leads... (/)"
              className={`w-full h-9 rounded-xl bg-slate-50 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-zinc-500 transition-all ${
                isSearchExpanded || searchQuery ? "pl-8 pr-7" : "pl-9 cursor-pointer"
              }`}
              title="Search leads, doctors, domains (press '/')"
            />
            <button
              type="button"
              onClick={() => {
                setIsSearchExpanded(true);
                searchInputRef.current?.focus();
              }}
              className="absolute left-2.5 text-slate-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
              title="Search (press '/')"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 text-slate-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors p-0.5"
                title="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* Date Filter Dropdown */}
        {onDateFilterChange && (
          <Select
            value={dateFilter}
            onChange={(val) => onDateFilterChange(val)}
            icon={Calendar}
            options={[
              { value: "all", label: `All Dates (${countDisplay})` },
              ...availableDates.map(({ date, count }) => ({
                value: date,
                label: `${formatGroupDate(date)} (${count})`,
              })),
            ]}
            title="Filter by discovered date"
            triggerClassName="!h-9 !py-1.5 !px-3 font-medium"
          />
        )}

        {/* Circular Refresh Button */}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-50 dark:bg-zinc-800/80 hover:bg-slate-100 dark:hover:bg-zinc-700 border border-slate-200/80 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            title="Refresh Leads from Database"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        )}
      </div>
    </div>
  );
};
