"use client";

import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  Archive,
  CheckCircle2,
  Clock,
  Flame,
  LayoutGrid,
  MessageSquare,
} from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { KanbanColumn } from "./KanbanColumn";
import { isLeadClosedLost } from "./KanbanBatchGroup";
import { BoardToolbar } from "./BoardToolbar";
import { FocusedLeadsList } from "./FocusedLeadsList";
import { autopilotApi } from "@/api/autopilotApi";
import { KanbanSkeleton } from "@/components/ui/Skeleton";

export function KanbanBoardView() {
  const {
    activeHustle,
    leads,
    archivedLeads,
    archivedLoading,
    refreshArchivedLeads,
    loading,
    activeSmartView,
    setActiveSmartView,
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
    dragOverStageId,
    setDragOverStageId,
    draggingLeadId,
    setDraggingLeadId,
    handleStageChange,
    handleApproveAndSend,
    selectedLeadId,
    setSelectedLeadId,
    setNewLeadModalOpen,
    openLogCallModal,
    openInboxForLead,
    loadAll,
    notify,
  } = useCRM();

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchExpanded, setSearchExpanded] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Keyboard shortcut: Press "/" to focus search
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
  const [hideEmptyStages, setHideEmptyStages] = useState<boolean>(true);
  const [batchGroupingEnabled, setBatchGroupingEnabled] = useState<boolean>(true);
  const [syncingBatches, setSyncingBatches] = useState<boolean>(false);

  const handleSyncBatches = async () => {
    if (!activeHustle || syncingBatches) return;
    setSyncingBatches(true);
    try {
      await autopilotApi.rebalanceBatches(activeHustle.id, false);
      await loadAll();
      notify("Organized unbatched leads into batches!");
    } catch (err) {
      notify(`Batch sync failed: ${err instanceof Error ? err.message : "unknown error"}`);
    } finally {
      setSyncingBatches(false);
    }
  };

  const handleDragOverColumn = useCallback((e: React.DragEvent, stageId: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStageId !== stageId) {
      setDragOverStageId(stageId);
    }
  }, [dragOverStageId, setDragOverStageId]);

  const handleDragLeaveColumn = useCallback((e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragOverStageId(null);
  }, [setDragOverStageId]);

  const handleDropOnColumn = useCallback((e: React.DragEvent, stageId: number) => {
    e.preventDefault();
    setDragOverStageId(null);
    const leadIdStr = e.dataTransfer.getData("text/plain");
    if (leadIdStr) {
      const leadId = Number(leadIdStr);
      const l = leads.find((x) => x.id === leadId);
      if (l && l.stage_id !== stageId) {
        handleStageChange(l, stageId);
      }
    }
    setDraggingLeadId(null);
  }, [leads, handleStageChange, setDragOverStageId, setDraggingLeadId]);

  const handleOpenAddLead = useCallback(() => {
    setNewLeadModalOpen(true);
  }, [setNewLeadModalOpen]);

  const handleSelectLead = useCallback((id: number) => {
    setSelectedLeadId(id);
  }, [setSelectedLeadId]);

  const handleAdvanceStage = useCallback((lead: any, stageId: number) => {
    handleStageChange(lead, stageId);
  }, [handleStageChange]);

  const isAllActive = activeSmartView === "all_active";

  // Smart view metadata configuration
  const smartViewConfig: Record<
    string,
    { label: string; icon: React.ComponentType<{ className?: string }>; color: string; description: string }
  > = {
    all_active: {
      label: "All Active Pipeline",
      icon: LayoutGrid,
      color: "text-indigo-500",
      description: "Full-scale pipeline overview across all active deal stages",
    },
    review_tray: {
      label: "Review Tray (Ready to Pitch)",
      icon: CheckCircle2,
      color: "text-emerald-500",
      description: "Clinics with completed demo packages staged and awaiting pitch dispatch",
    },
    due_today: {
      label: "Due Today & Overdue",
      icon: Clock,
      color: "text-amber-500",
      description: "High-priority outreach and follow-up tasks scheduled for today",
    },
    hot_intent: {
      label: "Hot Demo Viewers",
      icon: Flame,
      color: "text-rose-500",
      description: "Clinics showing strong buying intent and active demo engagement",
    },
    replied_warm: {
      label: "Active Replies",
      icon: MessageSquare,
      color: "text-blue-500",
      description: "Interested dental clinics with active inbound replies",
    },
    archived: {
      label: "Archived & Do Not Contact",
      icon: Archive,
      color: "text-slate-400",
      description: "Archived clinics and leads marked as Do Not Contact",
    },
    archived_dnc: {
      label: "Archived & Do Not Contact",
      icon: Archive,
      color: "text-slate-400",
      description: "Archived clinics and leads marked as Do Not Contact",
    },
  };

  const currentViewInfo = smartViewConfig[activeSmartView] || {
    label: activeSmartView.replace(/_/g, " ").toUpperCase(),
    icon: LayoutGrid,
    color: "text-indigo-500",
    description: "Filtered subset of pipeline leads",
  };
  const CurrentViewIcon = currentViewInfo.icon;

  // Filtered leads for the focused list view when a specific smart view is selected
  const focusedLeads = useMemo(() => {
    const isArchivedView = activeSmartView === "archived" || activeSmartView === "archived_dnc";
    const sourceLeads = isArchivedView ? archivedLeads : leads;
    const query = searchQuery.trim().toLowerCase();
    const candidateLeads = sourceLeads.filter((lead) => {
      const stage = activeHustle?.stages.find((s) => s.id === lead.stage_id);
      const stageSlug = (lead.stage_slug ?? stage?.slug ?? "").toLowerCase();

      if (activeSmartView === "review_tray") {
        if (stageSlug !== "package_ready" && stageSlug !== "review_tray") return false;
      } else if (activeSmartView === "due_today") {
        const nowTs = Date.now();
        const nextActionDueTs = lead.next_action_due_at ? new Date(lead.next_action_due_at).getTime() : null;
        const nextFollowupDueTs = lead.next_followup_at ? new Date(lead.next_followup_at).getTime() : null;
        const isActionDue = nextActionDueTs !== null && nextActionDueTs <= nowTs;
        const isFollowupDue = nextFollowupDueTs !== null && nextFollowupDueTs <= nowTs;
        const isDue = isActionDue || isFollowupDue || lead.needs_followup === true;
        if (!isDue) return false;
      } else if (activeSmartView === "hot_intent") {
        const demoViews = (lead as any).demo_views_count ?? (lead as any).demo_views ?? lead.events?.filter((e) => e.event_type === "demo_view" || e.event_type === "page_view").length ?? lead.events?.length ?? 0;
        const isDemoViewedStage = stageSlug === "demo_viewed" || stageSlug === "viewed_demo";
        if (demoViews <= 0 && !isDemoViewedStage) return false;
      } else if (activeSmartView === "replied_warm") {
        const isRepliedStage = stageSlug === "replied";
        const isRepliedStatus = lead.status === "REPLIED";
        if (!isRepliedStage && !isRepliedStatus) return false;
      } else if (isArchivedView) {
        if (!isLeadClosedLost(lead, activeHustle?.stages)) return false;
      } else {
        // Active smart views: exclude CLOSED_LOST / archived / DNC leads
        if (isLeadClosedLost(lead, activeHustle?.stages)) return false;
      }
      return true;
    });

    const baseSet = candidateLeads;

    return baseSet
      .filter((l) => (filterMinFit > 0 ? l.fit_score >= filterMinFit : true))
      .filter((l) => (filterVerifiedOnly ? l.facts?.some((f) => f.verified_by_two_sources) : true))
      .filter((l) => {
        if (!query) return true;
        return (
          l.name.toLowerCase().includes(query) ||
          (l.doctor_name && l.doctor_name.toLowerCase().includes(query)) ||
          (l.locality && l.locality.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => {
        if (sortBy === "fit") return sortOrder === "asc" ? a.fit_score - b.fit_score : b.fit_score - a.fit_score;
        if (sortBy === "intent") return sortOrder === "asc" ? a.intent_score - b.intent_score : b.intent_score - a.intent_score;
        if (sortBy === "deal") return sortOrder === "asc" ? (a.deal_value_inr || 25000) - (b.deal_value_inr || 25000) : (b.deal_value_inr || 25000) - (a.deal_value_inr || 25000);
        if (sortBy === "name") return sortOrder === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
        if (sortBy === "due") {
          const dA = a.next_action_due_at ? new Date(a.next_action_due_at).getTime() : 0;
          const dB = b.next_action_due_at ? new Date(b.next_action_due_at).getTime() : 0;
          return sortOrder === "asc" ? dA - dB : dB - dA;
        }
        return 0;
      });
  }, [leads, archivedLeads, activeSmartView, activeHustle?.stages, isAllActive, filterMinFit, filterVerifiedOnly, searchQuery, sortBy, sortOrder]);

  // Overall count for Total in View badge
  const totalCount = useMemo(() => {
    if (!isAllActive) return focusedLeads.length;
    const query = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      // Exclude CLOSED_LOST from active board total
      if (isLeadClosedLost(l, activeHustle?.stages)) return false;
      if (filterMinFit > 0 && l.fit_score < filterMinFit) return false;
      if (filterVerifiedOnly && !l.facts?.some((f) => f.verified_by_two_sources)) return false;
      if (query) {
        const nameMatch = l.name.toLowerCase().includes(query);
        const doctorMatch = l.doctor_name?.toLowerCase().includes(query);
        const localityMatch = l.locality?.toLowerCase().includes(query);
        if (!nameMatch && !doctorMatch && !localityMatch) return false;
      }
      return true;
    }).length;
  }, [leads, isAllActive, focusedLeads.length, activeHustle?.stages, filterMinFit, filterVerifiedOnly, searchQuery]);

  if (loading || !activeHustle) {
    return <KanbanSkeleton />;
  }

  return (
    <div className="space-y-4">
      <BoardToolbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchExpanded={searchExpanded}
        setSearchExpanded={setSearchExpanded}
        searchInputRef={searchInputRef}
        filterPopoverOpen={filterPopoverOpen}
        setFilterPopoverOpen={setFilterPopoverOpen}
        filterMinFit={filterMinFit}
        setFilterMinFit={setFilterMinFit}
        filterVerifiedOnly={filterVerifiedOnly}
        setFilterVerifiedOnly={setFilterVerifiedOnly}
        sortPopoverOpen={sortPopoverOpen}
        setSortPopoverOpen={setSortPopoverOpen}
        sortBy={sortBy}
        setSortBy={setSortBy}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
        isAllActive={isAllActive}
        batchGroupingEnabled={batchGroupingEnabled}
        setBatchGroupingEnabled={setBatchGroupingEnabled}
        syncingBatches={syncingBatches}
        handleSyncBatches={handleSyncBatches}
        batchSize={activeHustle.channel_limits?.batch_size ?? 25}
        hideEmptyStages={hideEmptyStages}
        setHideEmptyStages={() => setHideEmptyStages(!hideEmptyStages)}
        toggleLabel={hideEmptyStages ? "Hide Empty Stages" : "Show All Stages"}
        activeSmartView={activeSmartView}
        archivedLoading={archivedLoading}
        refreshArchivedLeads={refreshArchivedLeads}
        totalCount={totalCount}
      />

      {/* DUAL DISPLAY MODE: Full-Scale Kanban for All Active vs Focused List View for Smart Filters */}
      {isAllActive ? (
        /* ==================== 1. FULL-SCALE KANBAN COLUMNS ==================== */
        <div className="flex gap-4 overflow-x-auto pb-6 snap-x snap-mandatory touch-pan-x">
          {activeHustle.stages
            .filter((stage) => !stage.is_lost && stage.slug !== "lost" && stage.slug !== "closed_lost")
            .map((stage, sIdx) => {
            const stageLeads = leads.filter((l) => l.stage_id === stage.id && !isLeadClosedLost(l, activeHustle.stages));
            const query = searchQuery.trim().toLowerCase();
            const filteredLeads = stageLeads
              .filter((l) => (filterMinFit > 0 ? l.fit_score >= filterMinFit : true))
              .filter((l) => (filterVerifiedOnly ? l.facts?.some((f) => f.verified_by_two_sources) : true))
              .filter((l) => {
                if (!query) return true;
                return (
                  l.name.toLowerCase().includes(query) ||
                  (l.doctor_name && l.doctor_name.toLowerCase().includes(query)) ||
                  (l.locality && l.locality.toLowerCase().includes(query))
                );
              })
              .sort((a, b) => {
                if (sortBy === "fit") return sortOrder === "asc" ? a.fit_score - b.fit_score : b.fit_score - a.fit_score;
                if (sortBy === "intent") return sortOrder === "asc" ? a.intent_score - b.intent_score : b.intent_score - a.intent_score;
                if (sortBy === "deal") return sortOrder === "asc" ? (a.deal_value_inr || 25000) - (b.deal_value_inr || 25000) : (b.deal_value_inr || 25000) - (a.deal_value_inr || 25000);
                if (sortBy === "name") return sortOrder === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
                if (sortBy === "due") {
                  const dA = a.next_action_due_at ? new Date(a.next_action_due_at).getTime() : 0;
                  const dB = b.next_action_due_at ? new Date(b.next_action_due_at).getTime() : 0;
                  return sortOrder === "asc" ? dA - dB : dB - dA;
                }
                return 0;
              });

            const stageColors = [
              "bg-indigo-500",
              "bg-amber-500",
              "bg-emerald-500",
              "bg-blue-500",
              "bg-purple-500",
              "bg-rose-500",
            ];
            const dotColor = stageColors[sIdx % stageColors.length];

            return (
              <KanbanColumn
                key={stage.id}
                stage={stage}
                allStages={activeHustle.stages}
                leads={filteredLeads}
                isDragOver={dragOverStageId === stage.id}
                draggingLeadId={draggingLeadId}
                selectedLeadId={selectedLeadId}
                hideEmpty={hideEmptyStages}
                batchGroupingEnabled={batchGroupingEnabled}
                stageColorClass={dotColor}
                onDragOver={(e) => handleDragOverColumn(e, stage.id)}
                onDragLeave={handleDragLeaveColumn}
                onDrop={(e) => handleDropOnColumn(e, stage.id)}
                onLeadSelect={handleSelectLead}
                onAdvanceLeadStage={handleAdvanceStage}
                onApproveAndSend={handleApproveAndSend}
                onAddLead={handleOpenAddLead}
              />
            );
          })}
        </div>
      ) : (
        <FocusedLeadsList
          activeSmartView={activeSmartView}
          archivedLoading={archivedLoading}
          focusedLeads={focusedLeads}
          stages={activeHustle.stages}
          currentViewLabel={currentViewInfo.label}
          CurrentViewIcon={CurrentViewIcon}
          setActiveSmartView={setActiveSmartView}
          setSelectedLeadId={setSelectedLeadId}
          openInboxForLead={openInboxForLead}
          openLogCallModal={openLogCallModal}
        />
      )}
    </div>
  );
}
