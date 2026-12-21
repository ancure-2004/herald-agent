"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { Select } from "@/components/ui/Select";
import { DiscoveryLead, CockpitStateResponse } from "../types";
import { LeadDataTable } from "./LeadDataTable";
import { FloatingActionBar } from "./FloatingActionBar";
import { DiscoveryConsole } from "./DiscoveryConsole";
import { DiscoveryLeadDrawer } from "./DiscoveryLeadDrawer";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { apiFetch } from "@/lib/api/client";
import { getPollingInterval } from "@/lib/utils/polling";
import { DELHI_NCR_PRESETS, isLeadLost, mapLeadToDiscoveryLead } from "./discoveryHelpers";
import { DiscoveryFunnelBento } from "./DiscoveryFunnelBento";
import { DiscoveryLauncherToolbar } from "./DiscoveryLauncherToolbar";

export { mapLeadToDiscoveryLead };
import {
  Sparkles,
  CheckCircle2,
  Compass,
  Loader2,
  Database,
  MapPin,
  FlaskConical,
  Square,
  ChevronDown,
} from "lucide-react";

type FilterView = "all" | "needs-verification" | "high-intent" | "ready-for-demo";


// Module-level cache: lives as long as the app session
type DiscoveryTabCache = {
  leads: DiscoveryLead[];
  stagedCount: number;
  discoveredTodayCount: number;
  filteredCount: number;
};
let discoveryTabCache: DiscoveryTabCache | null = null;

export const DiscoveryTab: React.FC = () => {
  const [leads, setLeads] = useState<DiscoveryLead[]>(() => discoveryTabCache?.leads ?? []);
  const [hasLoaded, setHasLoaded] = useState<boolean>(() => discoveryTabCache !== null);
  const [isLoadingLeads, setIsLoadingLeads] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterView>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [inspectedLead, setInspectedLead] = useState<DiscoveryLead | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  // Locality & Runner Controls
  const [discoveryLocality, setDiscoveryLocality] = useState<string>("Delhi NCR");
  const [isTestingMode, setIsTestingMode] = useState<boolean>(false);
  const [isDiscovering, setIsDiscovering] = useState<boolean>(false);
  const [isStopping, setIsStopping] = useState<boolean>(false);
  const [isConsoleOpen, setIsConsoleOpen] = useState<boolean>(true);

  // Cockpit Telemetry State for KPIs
  const [stagedCount, setStagedCount] = useState<number>(() => discoveryTabCache?.stagedCount ?? 0);
  const [discoveredTodayCount, setDiscoveredTodayCount] = useState<number>(() => discoveryTabCache?.discoveredTodayCount ?? 0);
  const [filteredCount, setFilteredCount] = useState<number>(() => discoveryTabCache?.filteredCount ?? 0);
  const [discoveryFunnel, setDiscoveryFunnel] = useState({ runId: null as number | null, rawScanned: 0, uniqueNoWebsite: 0, mobileVerified: 0, staged: 0, dropped: 0 });
  const [funnelAnimStep, setFunnelAnimStep] = useState<number>(4);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  // Sync leads from database
  const syncLeadsFromDb = useCallback(async () => {
    setIsLoadingLeads(true);
    try {
      const dbLeads = await apiFetch<Array<Record<string, any>>>("/api/leads?hustle_id=1");
      if (Array.isArray(dbLeads)) {
        const activeDbLeads = dbLeads.filter((l) => !isLeadLost(l));
        setLeads(activeDbLeads.map(mapLeadToDiscoveryLead));
      }
    } catch {
      // Keep cached data if offline
    } finally {
      setHasLoaded(true);
      setIsLoadingLeads(false);
    }
  }, []);

  // Fetch Cockpit Telemetry metrics
  const fetchCockpitTelemetry = useCallback(async () => {
    try {
      const res = await apiFetch<CockpitStateResponse>("/api/autopilot/cockpit-state");
      if (res?.metrics) {
        if (typeof res.metrics.stagedPoolCount === "number") {
          setStagedCount(res.metrics.stagedPoolCount);
        }
        if (typeof res.metrics.candidateFound === "number") {
          setDiscoveredTodayCount(res.metrics.candidateFound);
        }
        if (typeof res.metrics.droppedCount === "number") {
          setFilteredCount(res.metrics.droppedCount);
        }
        const df = (res.metrics as Record<string, any>).discoveryFunnel;
        if (df && typeof df === "object") {
          setDiscoveryFunnel((prev) => {
            if (prev.runId !== df.runId || prev.staged !== df.staged || prev.rawScanned !== df.rawScanned) {
              setFunnelAnimStep(1);
              setTimeout(() => setFunnelAnimStep(2), 120);
              setTimeout(() => setFunnelAnimStep(3), 240);
              setTimeout(() => setFunnelAnimStep(4), 360);
            }
            return { runId: df.runId ?? null, rawScanned: Number(df.rawScanned ?? 0), uniqueNoWebsite: Number(df.uniqueNoWebsite ?? 0), mobileVerified: Number(df.mobileVerified ?? 0), staged: Number(df.staged ?? 0), dropped: Number(df.dropped ?? 0) };
          });
        }
      }
      if (res?.is_running !== undefined) {
        setIsDiscovering(res.is_running);
      }
    } catch {
      // Telemetry fallback
    }
  }, []);

  // Initial mount sync
  useEffect(() => {
    syncLeadsFromDb();
    fetchCockpitTelemetry();
  }, [syncLeadsFromDb, fetchCockpitTelemetry]);

  // Persist real data to module cache
  useEffect(() => {
    if (!hasLoaded) return;
    discoveryTabCache = { leads, stagedCount, discoveredTodayCount, filteredCount };
  }, [hasLoaded, leads, stagedCount, discoveredTodayCount, filteredCount]);

  // Periodic poll during active discovery with network and tab-visibility backoff
  useEffect(() => {
    if (!isDiscovering) return;
    let timer: NodeJS.Timeout | null = null;
    let isCancelled = false;

    const scheduleNext = () => {
      if (isCancelled || !isDiscovering) return;
      const interval = getPollingInterval(2500, 10000);
      timer = setTimeout(async () => {
        try {
          await fetchCockpitTelemetry();
        } finally {
          scheduleNext();
        }
      }, interval);
    };

    scheduleNext();

    return () => {
      isCancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isDiscovering, fetchCockpitTelemetry]);

  const handleStartDiscovery = async () => {
    setIsDiscovering(true);
    setIsConsoleOpen(true);
    try {
      const res = await apiFetch<{ status?: string; message?: string }>("/api/autopilot/discover", {
        method: "POST",
        body: JSON.stringify({
          locality: discoveryLocality || "Delhi NCR",
          target_count: isTestingMode ? 2 : 20,
          testing_mode: isTestingMode,
          async_mode: true,
        }),
      });

      if (res?.status === "full") {
        showNotification(res.message || "Staging buffer is full (210/210 leads). Build demos first!");
        setIsDiscovering(false);
      } else {
        showNotification(res?.message || "Lead discovery started in background! Streaming live logs below...");
        setTimeout(() => syncLeadsFromDb(), 3000);
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Discovery request failed";
      if (errMsg.includes("409") || errMsg.includes("already in progress")) {
        showNotification("Discovery run already in progress! Check live stream below.");
      } else {
        showNotification(errMsg);
        setIsDiscovering(false);
      }
    }
  };

  const handleStopDiscovery = async () => {
    setIsStopping(true);
    try {
      const res = await apiFetch<{ status?: string; run_id?: number; detail?: string }>("/api/autopilot/stop", {
        method: "POST",
      });
      if (res?.status === "cancelling") {
        showNotification("Discovery stopping... all staged leads are safely saved in the database!");
      } else if (res?.status === "no_run_active") {
        showNotification("No discovery run currently active.");
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Failed to stop discovery";
      showNotification(errMsg);
    } finally {
      setIsStopping(false);
      setIsDiscovering(false);
      fetchCockpitTelemetry();
      syncLeadsFromDb();
    }
  };

  // Funnel & Telemetry Computed Stats (Left Funnel = latest Discovery run only)
  const funnelRawScanned = discoveryFunnel.rawScanned;
  const funnelUniqueNoSite = discoveryFunnel.uniqueNoWebsite;
  const funnelMobileVerified = discoveryFunnel.mobileVerified;
  const funnelStaged = discoveryFunnel.staged;

  const funnelUniquePct = funnelRawScanned > 0 ? Math.min(100, Math.round((funnelUniqueNoSite / funnelRawScanned) * 100)) : 0;
  const funnelMobilePct = funnelRawScanned > 0 ? Math.min(100, Math.round((funnelMobileVerified / funnelRawScanned) * 100)) : 0;
  const funnelStagedPct = funnelRawScanned > 0 ? Math.min(100, Math.round((funnelStaged / funnelRawScanned) * 100)) : 0;

  // Breakdown metrics for right Staged Buffer Capacity card (strictly scoped to currently STAGED leads)
  const stagedMobileVerifiedCount = useMemo(() => {
    return leads.filter((l) => Boolean(l.phone)).length;
  }, [leads]);

  const highIntentCount = useMemo(() => {
    return leads.filter((l) => l.tags.includes("High Intent") || l.verification.confidenceScore >= 85).length;
  }, [leads]);

  const needsWebsiteCount = useMemo(() => {
    return leads.filter((l) => l.verification.status === "pending" || l.verification.status === "risky").length;
  }, [leads]);

  // Available discovered dates (YYYY-MM-DD) sorted descending
  const availableDates = useMemo(() => {
    const counts = new Map<string, number>();
    leads.forEach((lead) => {
      const dateKey = (lead.createdAt || "").slice(0, 10);
      if (dateKey) {
        counts.set(dateKey, (counts.get(dateKey) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, count]) => ({ date, count }));
  }, [leads]);

  // Filtered Leads
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (dateFilter !== "all" && (lead.createdAt || "").slice(0, 10) !== dateFilter) {
        return false;
      }

      const matchesSearch =
        lead.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.contactName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.contactEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.location.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (activeFilter === "needs-verification") {
        return lead.verification.status === "pending" || lead.verification.status === "risky";
      }
      if (activeFilter === "high-intent") {
        return lead.tags.includes("High Intent");
      }
      if (activeFilter === "ready-for-demo") {
        return lead.demoReady;
      }
      return true;
    });
  }, [leads, searchQuery, activeFilter, dateFilter]);

  // Selection Logic with Shift-Click
  const handleToggleSelect = (id: string, shiftKey: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);

      if (shiftKey && lastSelectedId) {
        const leadIds = filteredLeads.map((l) => l.id);
        const lastIdx = leadIds.indexOf(lastSelectedId);
        const currentIdx = leadIds.indexOf(id);

        if (lastIdx !== -1 && currentIdx !== -1) {
          const start = Math.min(lastIdx, currentIdx);
          const end = Math.max(lastIdx, currentIdx);
          for (let i = start; i <= end; i++) {
            next.add(leadIds[i]);
          }
          return next;
        }
      }

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

    setLastSelectedId(id);
  };

  const handleSelectAll = () => {
    if (selectedIds.size === filteredLeads.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredLeads.map((l) => l.id)));
    }
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    setLastSelectedId(null);
  };

  // Bulk Actions (only wired actions)
  const handleCopyPhones = () => {
    const phones = leads
      .filter((l) => selectedIds.has(l.id) && l.phone)
      .map((l) => l.phone!)
      .join("\n");
    if (!phones) {
      showNotification("No phone numbers found on selected leads");
      return;
    }
    navigator.clipboard.writeText(phones);
    showNotification(`Copied ${phones.split("\n").length} phone numbers to clipboard`);
  };

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold shadow-xl flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notification}</span>
        </div>
      )}

      {/* 1. Top Bento Row: 4-Stage Discovery Funnel + Buffer Telemetry */}
      <DiscoveryFunnelBento
        funnelRawScanned={funnelRawScanned} funnelUniqueNoSite={funnelUniqueNoSite}
        funnelMobileVerified={funnelMobileVerified} funnelStaged={funnelStaged}
        funnelUniquePct={funnelUniquePct} funnelMobilePct={funnelMobilePct}
        funnelStagedPct={funnelStagedPct} funnelAnimStep={funnelAnimStep}
        discoveredTodayCount={discoveredTodayCount} stagedCount={stagedCount}
        discoveryLocality={discoveryLocality} leadsCount={leads.length}
        stagedMobileVerifiedCount={stagedMobileVerifiedCount} highIntentCount={highIntentCount}
        needsWebsiteCount={needsWebsiteCount} droppedCount={discoveryFunnel.dropped || filteredCount}
      />

      <DiscoveryLauncherToolbar
        discoveryLocality={discoveryLocality} setDiscoveryLocality={setDiscoveryLocality}
        isTestingMode={isTestingMode} setIsTestingMode={setIsTestingMode}
        isDiscovering={isDiscovering} isStopping={isStopping}
        handleStopDiscovery={handleStopDiscovery} handleStartDiscovery={handleStartDiscovery}
      />

      {/* 3. Kestrel-Style 2-Pane Execution Console (Placed DIRECTLY BELOW Launcher) */}
      <DiscoveryConsole
        locality={discoveryLocality} isTestingMode={isTestingMode} isDiscovering={isDiscovering}
        stagedCount={stagedCount} filteredCount={filteredCount} discoveredTodayCount={discoveredTodayCount}
        isOpen={isConsoleOpen} onToggleOpen={() => setIsConsoleOpen((prev) => !prev)}
      />

      {/* 4. Overhauled Staged Leads Table with Integrated Filter Header Bar */}
      {!hasLoaded ? (
        <TableSkeleton rows={8} columns={6} />
      ) : leads.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16 rounded-2xl bg-white dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-zinc-700 text-center">
          <Database className="w-6 h-6 text-slate-400" />
          <div className="text-sm font-semibold text-slate-700 dark:text-zinc-200">No leads yet</div>
          <div className="text-xs text-slate-500 dark:text-zinc-400">Run Lead Discovery to fill the staging buffer.</div>
        </div>
      ) : (
        <LeadDataTable
          leads={filteredLeads} totalCount={leads.length} selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect} onSelectAll={handleSelectAll} onRowClick={setInspectedLead}
          activeFilter={activeFilter} onFilterChange={setActiveFilter}
          dateFilter={dateFilter} onDateFilterChange={setDateFilter} availableDates={availableDates}
          searchQuery={searchQuery} onSearchChange={setSearchQuery} isLoading={isLoadingLeads}
          onRefresh={() => { syncLeadsFromDb(); fetchCockpitTelemetry(); showNotification("Synced leads & telemetry from database"); }}
        />
      )}

      {/* Floating Bulk Action Bar */}
      <FloatingActionBar
        selectedCount={selectedIds.size}
        onClearSelection={handleClearSelection}
        onCopyPhones={handleCopyPhones}
      />

      {/* Structured Discovery Lead Drawer */}
      <DiscoveryLeadDrawer
        lead={inspectedLead}
        onClose={() => setInspectedLead(null)}
      />
    </div>
  );
};
