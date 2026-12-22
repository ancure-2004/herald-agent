"use client";

import React, { useMemo, useState, useRef, useEffect, useCallback } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useCRM } from "@/context/CRMContext";
import {
  deriveOutreachSentAt,
  isLeadLost,
  isLeadSent,
  isLeadWon,
} from "./leadsTableHelpers";
import { LeadsTableKpiStrip } from "./LeadsTableKpiStrip";
import { LeadsTableFilterBar } from "./LeadsTableFilterBar";
import { LeadsTableBatchBar } from "./LeadsTableBatchBar";
import { LeadsTableRow } from "./LeadsTableRow";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const LeadsTableView = React.memo(function LeadsTableView() {
  const {
    leads,
    loading,
    setSelectedLeadId,
    activeHustle,
    handleBatchStageChange,
    handleBatchArchive,
  } = useCRM();

  const tableContainerRef = useRef<HTMLDivElement>(null);

  // --- Selection state for batch actions ---
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  // --- Search ---
  const [searchQuery, setSearchQuery] = useState("");
  const [searchExpanded, setSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setSearchExpanded(true);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // --- Filter state ---
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);

  const [monthFilter, setMonthFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [outreachFilter, setOutreachFilter] = useState<"ALL" | "SENT" | "UNSENT">("ALL");
  const [batchFilter, setBatchFilter] = useState("");
  const [foundDateFilter, setFoundDateFilter] = useState("");

  // Close filter popover on outside click or Escape key
  useEffect(() => {
    if (!filtersOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(e.target as Node) &&
        filterButtonRef.current &&
        !filterButtonRef.current.contains(e.target as Node)
      ) {
        setFiltersOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [filtersOpen]);

  // --- Derived option lists ---
  const availableMonths = useMemo(() => {
    const seen = new Set<string>();
    leads.forEach((l: any) => {
      if (l.created_at) seen.add(l.created_at.slice(0, 7));
      const sentTs = deriveOutreachSentAt(l);
      if (sentTs) seen.add(sentTs.slice(0, 7));
    });
    return Array.from(seen).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
  }, [leads]);

  const stages = useMemo(() => {
    return activeHustle?.stages || [];
  }, [activeHustle]);

  const batchIds = useMemo(() => {
    const seen = new Set<string>();
    leads.forEach((l: any) => {
      const bid = l.custom_fields?.batch_id;
      if (bid) seen.add(bid);
    });
    return Array.from(seen).sort();
  }, [leads]);

  // --- Filtered leads (Scopes both KPI cards & table) ---
  const filteredLeads = useMemo(() => {
    let result = leads as any[];

    // 1. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((l) => {
        const phones = Array.isArray(l.phones) ? l.phones.join(" ") : "";
        return (
          (l.name ?? "").toLowerCase().includes(q) ||
          (l.doctor_name ?? "").toLowerCase().includes(q) ||
          (l.primary_phone ?? "").toLowerCase().includes(q) ||
          phones.toLowerCase().includes(q) ||
          (l.locality ?? "").toLowerCase().includes(q) ||
          (l.city ?? "").toLowerCase().includes(q) ||
          (l.address ?? "").toLowerCase().includes(q) ||
          (l.email ?? "").toLowerCase().includes(q) ||
          (l.instagram_handle ?? "").toLowerCase().includes(q) ||
          (l.custom_fields?.batch_id ?? "").toLowerCase().includes(q)
        );
      });
    }

    // 2. Month filter (Derived from lead creation or outreach send date)
    if (monthFilter) {
      result = result.filter((l) => {
        const createdMonth = l.created_at ? l.created_at.slice(0, 7) : "";
        const sentTs = deriveOutreachSentAt(l);
        const sentMonth = sentTs ? sentTs.slice(0, 7) : "";
        return createdMonth === monthFilter || sentMonth === monthFilter;
      });
    }

    // 3. Stage / Status filter
    if (stageFilter) {
      if (stageFilter === "won") {
        result = result.filter(isLeadWon);
      } else if (stageFilter === "lost") {
        result = result.filter(isLeadLost);
      } else if (stageFilter === "sent") {
        result = result.filter(isLeadSent);
      } else if (stageFilter === "unsent") {
        result = result.filter((l) => !isLeadSent(l));
      } else {
        result = result.filter((l) => {
          const stageSlug = (l.stage_slug ?? l.stage_rel?.slug ?? l.stage ?? "").toLowerCase();
          const targetStage = stages.find((s) => s.slug.toLowerCase() === stageFilter.toLowerCase());
          if (targetStage && l.stage_id === targetStage.id) return true;
          return stageSlug === stageFilter.toLowerCase();
        });
      }
    }

    // 4. Outreach status filter
    if (outreachFilter === "SENT") {
      result = result.filter(isLeadSent);
    } else if (outreachFilter === "UNSENT") {
      result = result.filter((l) => !isLeadSent(l));
    }

    // 5. Batch filter
    if (batchFilter) {
      result = result.filter((l) => l.custom_fields?.batch_id === batchFilter);
    }

    // 6. Specific date filter
    if (foundDateFilter) {
      result = result.filter((l) => (l.created_at ?? "").slice(0, 10) === foundDateFilter);
    }

    return result;
  }, [leads, searchQuery, monthFilter, stageFilter, outreachFilter, batchFilter, foundDateFilter, stages]);

  // ---------------------------------------------------------------------------
  // KPI Metrics (Calculated from filteredLeads to stay strictly in scope)
  // ---------------------------------------------------------------------------
  const totalInTable = filteredLeads.length;
  const totalSent = useMemo(() => filteredLeads.filter(isLeadSent).length, [filteredLeads]);
  const totalLost = useMemo(() => filteredLeads.filter(isLeadLost).length, [filteredLeads]);
  const totalWon = useMemo(() => filteredLeads.filter(isLeadWon).length, [filteredLeads]);

  // Active filter count (for badge)
  const activeFilterCount = [
    !!monthFilter,
    !!stageFilter,
    outreachFilter !== "ALL",
    !!batchFilter,
    !!foundDateFilter,
  ].filter(Boolean).length;

  const resetFilters = useCallback(() => {
    setMonthFilter("");
    setStageFilter("");
    setOutreachFilter("ALL");
    setBatchFilter("");
    setFoundDateFilter("");
    setSearchQuery("");
    setSearchExpanded(false);
    setSelectedIds(new Set());
  }, []);

  const handleToggleSelect = useCallback((id: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    if (selectedIds.size === filteredLeads.length && filteredLeads.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredLeads.map((l: any) => l.id)));
    }
  }, [filteredLeads, selectedIds.size]);

  const handleClearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleBatchMoveStage = useCallback(async (stageId: number) => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setSelectedIds(new Set());
    await handleBatchStageChange(ids, stageId);
  }, [selectedIds, handleBatchStageChange]);

  const handleBatchArchiveSelected = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setSelectedIds(new Set());
    await handleBatchArchive(ids, true);
  }, [selectedIds, handleBatchArchive]);

  const rowVirtualizer = useVirtualizer({
    count: filteredLeads.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 52,
    overscan: 10,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const paddingTop = virtualRows.length > 0 ? virtualRows[0]?.start || 0 : 0;
  const paddingBottom =
    virtualRows.length > 0
      ? rowVirtualizer.getTotalSize() - (virtualRows[virtualRows.length - 1]?.end || 0)
      : 0;

  if (loading && leads.length === 0) {
    return <TableSkeleton rows={8} columns={10} />;
  }

  return (
    <div className="space-y-4 text-slate-900 dark:text-zinc-100">
      <LeadsTableKpiStrip
        totalSent={totalSent}
        totalInTable={totalInTable}
        totalLost={totalLost}
        totalWon={totalWon}
        totalInDatabase={leads.length}
        monthFilter={monthFilter}
      />

      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#18181B] shadow-xs overflow-hidden">
        <LeadsTableFilterBar
          totalInTable={totalInTable}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchExpanded={searchExpanded}
          setSearchExpanded={setSearchExpanded}
          searchInputRef={searchInputRef}
          filtersOpen={filtersOpen}
          setFiltersOpen={setFiltersOpen}
          filterPopoverRef={filterPopoverRef}
          filterButtonRef={filterButtonRef}
          monthFilter={monthFilter}
          setMonthFilter={setMonthFilter}
          stageFilter={stageFilter}
          setStageFilter={setStageFilter}
          outreachFilter={outreachFilter}
          setOutreachFilter={setOutreachFilter}
          batchFilter={batchFilter}
          setBatchFilter={setBatchFilter}
          foundDateFilter={foundDateFilter}
          setFoundDateFilter={setFoundDateFilter}
          availableMonths={availableMonths}
          stages={stages}
          batchIds={batchIds}
          activeFilterCount={activeFilterCount}
          resetFilters={resetFilters}
        />

        {/* Table Content */}
        <div ref={tableContainerRef} className="overflow-x-auto max-h-[calc(100vh-320px)] overflow-y-auto relative rounded-2xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-slate-50 dark:bg-[#18181B] backdrop-blur-sm shadow-xs">
              <tr className="border-b border-slate-200/70 dark:border-white/[0.06] text-slate-400 font-semibold text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all leads"
                    checked={filteredLeads.length > 0 && selectedIds.size === filteredLeads.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer w-3.5 h-3.5"
                  />
                </th>
                <th className="py-2.5 px-3 w-[190px] max-w-[190px]">Clinic &amp; Doctor</th>
                <th className="py-2.5 px-2.5 w-[110px]">Locality</th>
                <th className="py-2.5 px-2.5 w-[115px]">Contacts</th>
                <th className="py-2.5 px-2.5 w-[82px]">Batch</th>
                <th className="py-2.5 px-2.5 w-[92px]">Outreach</th>
                <th className="py-2.5 px-2.5 w-[86px]">Found</th>
                <th className="py-2.5 px-2.5 w-[130px]">Fit &amp; Intent</th>
                <th className="py-2.5 px-2.5">Next Step</th>
                <th className="py-2.5 px-3 text-right w-[88px]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
              {filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-slate-400 dark:text-zinc-500">
                    No leads match the current filters.
                  </td>
                </tr>
              ) : (
                <>
                  {paddingTop > 0 && (
                    <tr>
                      <td colSpan={10} style={{ height: `${paddingTop}px` }} />
                    </tr>
                  )}
                  {virtualRows.map((virtualRow) => {
                    const lead = filteredLeads[virtualRow.index];
                    if (!lead) return null;
                    return (
                      <LeadsTableRow
                        key={lead.id}
                        lead={lead}
                        index={virtualRow.index}
                        measureElement={rowVirtualizer.measureElement}
                        isSelected={selectedIds.has(lead.id)}
                        onSelectLead={setSelectedLeadId}
                        onToggleSelect={handleToggleSelect}
                      />
                    );
                  })}
                  {paddingBottom > 0 && (
                    <tr>
                      <td colSpan={10} style={{ height: `${paddingBottom}px` }} />
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <LeadsTableBatchBar
        selectedCount={selectedIds.size}
        stages={stages}
        onMoveStage={handleBatchMoveStage}
        onArchive={handleBatchArchiveSelected}
        onClear={handleClearSelection}
      />
    </div>
  );
});
