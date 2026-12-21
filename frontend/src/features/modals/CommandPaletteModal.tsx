"use client";

import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  X,
  Plus,
  Play,
  CheckCircle2,
  LayoutGrid,
  LayoutDashboard,
  Table as TableIcon,
  Zap,
} from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import {
  SearchFilterType,
  FILTER_CHIPS,
  DEFAULT_RECENT_SEARCHES,
  SETTINGS_SECTIONS,
  SelectableItem,
} from "./commandPaletteConfig";
import { CommandPaletteResults, CommandPaletteAction } from "./CommandPaletteResults";

export type { SearchFilterType };

export function CommandPaletteModal() {
  const {
    cmdKOpen,
    setCmdKOpen,
    cmdSearchQuery,
    setCmdSearchQuery,
    setSettingsModalOpen,
    leads,
    setSelectedLeadId,
    setActiveTab,
    setSettingsTab,
    setPipelineBoardExpanded,
    setNewLeadModalOpen,
    handleTriggerRefill,
    handleSyncBatchLinks,
    notify,
  } = useCRM();

  const [activeFilter, setActiveFilter] = useState<SearchFilterType>("all");
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(DEFAULT_RECENT_SEARCHES);
  const [mounted, setMounted] = useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("crm_recent_searches_v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentSearches(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const saveRecentSearches = useCallback((searches: string[]) => {
    setRecentSearches(searches);
    try {
      localStorage.setItem("crm_recent_searches_v1", JSON.stringify(searches));
    } catch {
      // ignore
    }
  }, []);

  const addRecentSearch = useCallback(
    (query: string) => {
      const q = query.trim();
      if (!q) return;
      const updated = [q, ...recentSearches.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, 6);
      saveRecentSearches(updated);
    },
    [recentSearches, saveRecentSearches]
  );

  const removeRecentSearch = useCallback(
    (item: string, e: React.MouseEvent) => {
      e.stopPropagation();
      saveRecentSearches(recentSearches.filter((s) => s !== item));
    },
    [recentSearches, saveRecentSearches]
  );

  useEffect(() => {
    if (cmdKOpen) {
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [cmdKOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdKOpen((prev) => !prev);
      } else if (e.key === "Escape" && cmdKOpen) {
        e.preventDefault();
        setCmdKOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cmdKOpen, setCmdKOpen]);

  const primaryActions = useMemo<CommandPaletteAction[]>(
    () => [
      {
        id: "add_lead",
        title: "+ Add New Lead",
        subtitle: "Register new clinic prospect into pipeline",
        icon: Plus,
        category: "actions",
        shortcut: "N",
        badge: "Action",
        run: () => setNewLeadModalOpen(true),
      },
      {
        id: "run_refill",
        title: "Run Stock Refill Batch",
        subtitle: "Execute automated 7-step acquisition pipeline",
        icon: Play,
        category: "actions",
        shortcut: "R",
        badge: "Autopilot",
        run: () => handleTriggerRefill(),
      },
      {
        id: "verify_links",
        title: "Verify Demo Previews & Sync",
        subtitle: "Run HTTP 200 health audits on preview themes",
        icon: CheckCircle2,
        category: "actions",
        shortcut: "V",
        badge: "Autopilot",
        run: () => handleSyncBatchLinks(),
      },
      {
        id: "nav_board",
        title: "Pipeline Kanban Board",
        subtitle: "Visual stage progression & lead columns",
        icon: LayoutGrid,
        category: "actions",
        shortcut: "B",
        badge: "View",
        run: () => {
          setActiveTab("board");
          setPipelineBoardExpanded(true);
        },
      },
      {
        id: "nav_table",
        title: "Full Leads Table",
        subtitle: "Filterable table with intent scores & inspect drawer",
        icon: TableIcon,
        category: "actions",
        shortcut: "T",
        badge: "View",
        run: () => setActiveTab("table"),
      },
      {
        id: "nav_dashboard",
        title: "Executive Dashboard",
        subtitle: "Pipeline metrics, deal value & stage breakdown",
        icon: LayoutDashboard,
        category: "actions",
        shortcut: "D",
        badge: "View",
        run: () => setActiveTab("dashboard"),
      },
      {
        id: "nav_sprint",
        title: "Evening Sprint Mode",
        subtitle: "Focused high-intent conversion sessions",
        icon: Zap,
        category: "actions",
        shortcut: "S",
        badge: "Sprint",
        run: () => setActiveTab("sprint"),
      },
    ],
    [setNewLeadModalOpen, handleTriggerRefill, handleSyncBatchLinks, setActiveTab, setPipelineBoardExpanded]
  );

  const filteredLeads = useMemo(() => {
    if (activeFilter === "actions" || activeFilter === "settings") return [];
    const q = cmdSearchQuery.trim().toLowerCase();
    if (activeFilter === "clinics") {
      if (!q) return leads.slice(0, 8);
      return leads.filter((l) => l.name.toLowerCase().includes(q) || (l.locality && l.locality.toLowerCase().includes(q))).slice(0, 8);
    }
    if (activeFilter === "doctors") {
      if (!q) return leads.filter((l) => Boolean(l.doctor_name)).slice(0, 8);
      return leads.filter((l) => l.doctor_name && l.doctor_name.toLowerCase().includes(q)).slice(0, 8);
    }
    if (!q) return [];
    return leads
      .filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          (l.doctor_name && l.doctor_name.toLowerCase().includes(q)) ||
          (l.locality && l.locality.toLowerCase().includes(q)) ||
          (l.city && l.city.toLowerCase().includes(q)) ||
          (l.primary_phone && l.primary_phone.includes(q))
      )
      .slice(0, 6);
  }, [leads, cmdSearchQuery, activeFilter]);

  const filteredActions = useMemo(() => {
    if (activeFilter === "clinics" || activeFilter === "doctors" || activeFilter === "settings") return [];
    const q = cmdSearchQuery.trim().toLowerCase();
    if (!q) return activeFilter === "actions" ? primaryActions : primaryActions.slice(0, 4);
    return primaryActions.filter((a) => a.title.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q));
  }, [primaryActions, cmdSearchQuery, activeFilter]);

  const filteredSettings = useMemo(() => {
    if (activeFilter === "clinics" || activeFilter === "doctors" || activeFilter === "actions") return [];
    const q = cmdSearchQuery.trim().toLowerCase();
    if (!q) return activeFilter === "settings" ? SETTINGS_SECTIONS : [];
    return SETTINGS_SECTIONS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.tabLabel.toLowerCase().includes(q) ||
        s.keywords.some((k) => k.includes(q))
    );
  }, [cmdSearchQuery, activeFilter]);

  const selectableItems: SelectableItem[] = useMemo(() => {
    const items: SelectableItem[] = [];
    filteredLeads.forEach((lead) => items.push({ type: "lead", id: `lead-${lead.id}`, label: lead.name, item: lead }));
    filteredActions.forEach((act) => items.push({ type: "action", id: `act-${act.id}`, label: act.title, item: act }));
    filteredSettings.forEach((set) => items.push({ type: "setting", id: `set-${set.id}`, label: set.title, item: set }));
    return items;
  }, [filteredLeads, filteredActions, filteredSettings]);

  useEffect(() => {
    if (selectedIndex >= selectableItems.length) {
      setSelectedIndex(Math.max(0, selectableItems.length - 1));
    }
  }, [selectableItems.length, selectedIndex]);

  useEffect(() => {
    const activeEl = listContainerRef.current?.querySelector('[data-selected="true"]');
    if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const executeSelection = (item: SelectableItem) => {
    if (item.type === "lead") {
      addRecentSearch(item.item.name || item.label);
      setSelectedLeadId(Number(item.item.id));
    } else if (item.type === "action") {
      addRecentSearch(item.item.title || item.label);
      item.item.run?.();
    } else if (item.type === "setting") {
      const tabLabel = item.item.tabLabel || item.label;
      addRecentSearch(tabLabel);
      setSettingsTab(String(item.item.id));
      setSettingsModalOpen(true);
      notify(`Opened Settings: ${tabLabel}`, "ok");
    }
    setCmdKOpen(false);
    setCmdSearchQuery("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (selectableItems.length > 0) setSelectedIndex((prev) => (prev + 1) % selectableItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (selectableItems.length > 0) setSelectedIndex((prev) => (prev <= 0 ? selectableItems.length - 1 : prev - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const current = selectableItems[selectedIndex];
      if (current) executeSelection(current);
    }
  };

  if (!cmdKOpen || !mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cmd-palette-title"
      onClick={() => setCmdKOpen(false)}
      className="fixed inset-0 top-0 left-0 w-screen h-screen z-[99999] bg-black/60 dark:bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4 animate-in fade-in duration-150 overflow-hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-[#12151E] rounded-2xl border border-slate-200/90 dark:border-white/[0.1] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
      >
        {/* Top Input Header Bar */}
        <div className="p-4 border-b border-slate-100 dark:border-white/[0.08] flex items-center gap-3 bg-white dark:bg-[#1C1C1F]">
          <Search className="w-5 h-5 text-slate-400 dark:text-zinc-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={cmdSearchQuery}
            onChange={(e) => { setCmdSearchQuery(e.target.value); setSelectedIndex(0); }}
            onKeyDown={handleKeyDown}
            placeholder={
              activeFilter === "settings" ? "Search settings, quotas, MCP keys, appearance..."
                : activeFilter === "clinics" ? "Search clinics by name or locality..."
                : activeFilter === "doctors" ? "Search doctors by name..."
                : activeFilter === "actions" ? "Search quick actions and navigation..."
                : "Type a command or search clinics, doctors, settings..."
            }
            className="flex-1 bg-transparent text-sm sm:text-base font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            {cmdSearchQuery ? (
              <button type="button" onClick={() => { setCmdSearchQuery(""); setSelectedIndex(0); inputRef.current?.focus(); }} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer" title="Clear query">
                <X className="w-4 h-4" />
              </button>
            ) : null}
            <kbd className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-white/[0.08]">
              <span>ESC</span>
            </kbd>
          </div>
        </div>

        {/* Filter Chips Bar */}
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-zinc-500 mr-1 shrink-0">
            Filter:
          </span>
          {FILTER_CHIPS.map((chip) => {
            const Icon = chip.icon;
            const isActive = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setActiveFilter(chip.id);
                  setSelectedIndex(0);
                  inputRef.current?.focus();
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs"
                    : "bg-white dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/[0.08] hover:bg-slate-100 dark:hover:bg-white/[0.08]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>

        <CommandPaletteResults
          listContainerRef={listContainerRef}
          cmdSearchQuery={cmdSearchQuery}
          activeFilter={activeFilter}
          recentSearches={recentSearches}
          filteredLeads={filteredLeads}
          filteredSettings={filteredSettings}
          filteredActions={filteredActions}
          selectableItems={selectableItems}
          selectedIndex={selectedIndex}
          setCmdSearchQuery={setCmdSearchQuery}
          setSelectedIndex={setSelectedIndex}
          removeRecentSearch={removeRecentSearch}
          executeSelection={executeSelection}
        />

        {/* Bottom Keyboard Navigation Footer */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#1C1C1F] flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] font-mono text-[10px] font-semibold text-slate-600 dark:text-zinc-300">↑</kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] font-mono text-[10px] font-semibold text-slate-600 dark:text-zinc-300">↓</kbd>
              <span className="ml-1">Move</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] font-mono text-[10px] font-semibold text-slate-600 dark:text-zinc-300">↵</kbd>
              <span className="ml-1">Select</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] font-mono text-[10px] font-semibold text-slate-600 dark:text-zinc-300">ESC</kbd>
              <span className="ml-1">Quit</span>
            </span>
          </div>
          <div className="font-mono text-[10px] text-slate-400 dark:text-zinc-500 font-semibold tracking-wide">
            Herald Command Palette
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
