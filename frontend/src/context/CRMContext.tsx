"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api/client";
import { getPollingInterval } from "@/lib/utils/polling";
import { autopilotApi, leadsApi, settingsApi } from "@/api";
import { useSSE } from "@/hooks/useSSE";
import { useTheme } from "@/hooks/useTheme";
import { PipelineStepEvent } from "@/features/cockpit/types";
import { useSSEEvents } from "@/hooks/useSSEEvents";
import { useLeadMutations } from "@/hooks/useLeadMutations";
import {
  CopilotSuggestion,
  Hustle,
  Lead,
  MainTab,
  RunLog,
  SprintPlan,
  StockPlan,
} from "@/types";

import type {
  CRMTab, CRMContextType, AssistantHistoryItem, ToastState,
} from "./CRMContextTypes";
export type { CRMTab, CRMContextType };

import { useCRMState } from "./useCRMState";
import { useCRMData } from "./useCRMData";
import { useCRMOperations } from "./useCRMOperations";

export const CRMContext = createContext<CRMContextType | undefined>(undefined);

export function CRMProvider({ children }: { children: React.ReactNode }) {
  const { isDarkMode, toggleDarkMode, themeMode, setThemeMode } = useTheme();
  const state = useCRMState();
  const {
    selectedLeadId, setSelectedLeadId, activeTab, setActiveTabRaw, previousTab, setPreviousTab, settingsTab, setSettingsTab, surface, setSurface, cockpitTab, setCockpitTab, activeInboxLeadId, setActiveInboxLeadId, operatorProfile, setOperatorProfile, globalAutomationEnabled, setGlobalAutomationEnabledState, activeSmartView, setActiveSmartView, searchQuery, setSearchQuery, sidebarCollapsed, setSidebarCollapsedState, pipelineBoardExpanded, setPipelineBoardExpanded, hustles, setHustles, activeHustleId, setActiveHustleId, leads, setLeads, archivedLeads, setArchivedLeads, archivedLoaded, setArchivedLoaded, archivedLoading, setArchivedLoading, stockPlan, setStockPlan, sprintPlan, setSprintPlan, runs, setRuns, copilotSuggestions, setCopilotSuggestions, loading, setLoading, isBackendOffline, setIsBackendOffline, toast, setToast, sortPopoverOpen, setSortPopoverOpen, filterPopoverOpen, setFilterPopoverOpen, sortBy, setSortBy, sortOrder, setSortOrder, filterMinFit, setFilterMinFit, filterVerifiedOnly, setFilterVerifiedOnly, dashScheduleFilter, setDashScheduleFilter, draggingLeadId, setDraggingLeadId, dragOverStageId, setDragOverStageId, cmdKOpen, setCmdKOpen, cmdSearchQuery, setCmdSearchQuery, settingsModalOpen, setSettingsModalOpen, newLeadModalOpen, setNewLeadModalOpen, logCallModalOpen, setLogCallModalOpen, logCallLeadId, setLogCallLeadId, logReplyModalOpen, setLogReplyModalOpen, logReplyLeadId, setLogReplyLeadId, terminalLogs, setTerminalLogs, activeTerminalJob, setActiveTerminalJob, isOutreachRunning, setIsOutreachRunning, activeOutreachChannel, setActiveOutreachChannel, showPreviousRuns, setShowPreviousRuns, assistantOpen, setAssistantOpen, assistantMode, setAssistantMode, assistantPrompt, setAssistantPrompt, assistantLoading, setAssistantLoading, assistantHistory, setAssistantHistory, updateOperatorProfile, setActiveTab, handleBackToWorkspace, setSidebarCollapsed, archivedReqIdRef, openLogCallModal, openLogReplyModal, openInboxForLead, terminalContainerRef, lastLogSeqRef, notify, closeToast,
  } = state;

  const {
    checkBackendHealth, toggleGlobalAutomation, setGlobalAutomationEnabled,
    appendTerminalLines, syncTerminalLogs, loadAll, refreshArchivedLeads,
    activeHustle, bufferHealthPct, selectedLead,
  } = useCRMData(state);

  const onOutreachChange = useCallback((running: boolean, channel: "whatsapp" | "email" | "instagram" | null) => {
    setIsOutreachRunning(running);
    setActiveOutreachChannel(channel);
  }, []);

  const { liveFeed, latestPipelineStep } = useSSEEvents({
    appendTerminalLines,
    loadAll,
    onOutreachChange,
  });

  // Rehydrate running state after a reload (active_task looks like "closer_whatsapp").
  useEffect(() => {
    let cancelled = false;
    autopilotApi
      .getCockpitState(activeHustleId)
      .then((state) => {
        if (cancelled || !state.is_running || typeof state.active_task !== "string" || !state.active_task.startsWith("closer")) return;
        const ch = state.active_task.replace("closer_", "");
        setIsOutreachRunning(true);
        setActiveOutreachChannel(ch === "whatsapp" || ch === "email" || ch === "instagram" ? ch : null);
      })
      .catch(() => {
        // Non-fatal: the badge simply stays hidden until the next run starts.
      });
    return () => {
      cancelled = true;
    };
  }, [activeHustleId]);

  // Action Handlers
  const {
    handleStageChange,
    handleUpdateLead,
    handleBatchStageChange,
    handleBatchArchive,
    handleApproveAndSend,
  } = useLeadMutations({
    setLeads,
    loadAll,
    notify,
  });

  const {
    handleTriggerRefill, handleDayModeChange, handleSyncBatchLinks,
    handleRunScout, handleRunAuditor, handleRunCloser, handleStopAutomation,
    handleConfirmCommitment, handleAskDoSubmit, handleAssistantUndo,
  } = useCRMOperations({ ...state, loadAll, appendTerminalLines, syncTerminalLogs });

  const value = useMemo(() => ({
    activeTab,
    setActiveTab,
    surface,
    setSurface,
    cockpitTab,
    setCockpitTab,
    globalAutomationEnabled,
    toggleGlobalAutomation,
    setGlobalAutomationEnabled,
    activeSmartView,
    setActiveSmartView,
    searchQuery,
    setSearchQuery,
    sidebarCollapsed,
    setSidebarCollapsed,
    pipelineBoardExpanded,
    setPipelineBoardExpanded,
    isDarkMode,
    toggleDarkMode,
    themeMode,
    setThemeMode,
    settingsTab,
    setSettingsTab,
    previousTab,
    handleBackToWorkspace,
    operatorProfile,
    updateOperatorProfile,
    hustles,
    activeHustleId,
    setActiveHustleId,
    activeHustle,
    leads,
    setLeads,
    archivedLeads,
    setArchivedLeads,
    archivedLoaded,
    archivedLoading,
    refreshArchivedLeads,
    selectedLeadId,
    setSelectedLeadId,
    selectedLead,
    stockPlan,
    sprintPlan,
    runs,
    copilotSuggestions,
    bufferHealthPct,
    loading,
    isBackendOffline,
    checkBackendHealth,
    toast,
    notify,
    closeToast,
    liveFeed,
    terminalLogs,
    setTerminalLogs,
    activeTerminalJob,
    setActiveTerminalJob,
    appendTerminalLines,
    syncTerminalLogs,
    showPreviousRuns,
    setShowPreviousRuns,
    terminalContainerRef,
    latestPipelineStep,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    filterMinFit,
    setFilterMinFit,
    filterVerifiedOnly,
    setFilterVerifiedOnly,
    dashScheduleFilter,
    setDashScheduleFilter,
    sortPopoverOpen,
    setSortPopoverOpen,
    filterPopoverOpen,
    setFilterPopoverOpen,
    draggingLeadId,
    setDraggingLeadId,
    dragOverStageId,
    setDragOverStageId,
    cmdKOpen,
    setCmdKOpen,
    cmdSearchQuery,
    setCmdSearchQuery,
    settingsModalOpen,
    setSettingsModalOpen,
    newLeadModalOpen,
    setNewLeadModalOpen,
    logCallModalOpen,
    setLogCallModalOpen,
    logCallLeadId,
    setLogCallLeadId,
    openLogCallModal,
    logReplyModalOpen,
    setLogReplyModalOpen,
    logReplyLeadId,
    setLogReplyLeadId,
    openLogReplyModal,
    activeInboxLeadId,
    setActiveInboxLeadId,
    openInboxForLead,
    assistantOpen,
    setAssistantOpen,
    assistantMode,
    setAssistantMode,
    assistantPrompt,
    setAssistantPrompt,
    assistantLoading,
    assistantHistory,
    setAssistantHistory,
    handleAskDoSubmit,
    handleAssistantUndo,
    loadAll,
    handleStageChange,
    handleUpdateLead,
    handleBatchStageChange,
    handleBatchArchive,
    handleApproveAndSend,
    handleTriggerRefill,
    handleDayModeChange,
    handleSyncBatchLinks,
    handleRunScout,
    handleRunAuditor,
    handleRunCloser,
    handleStopAutomation,
    isOutreachRunning,
    activeOutreachChannel,
    handleConfirmCommitment,
  }), [
    activeTab,
    setActiveTab,
    surface,
    cockpitTab,
    globalAutomationEnabled,
    toggleGlobalAutomation,
    setGlobalAutomationEnabled,
    activeSmartView,
    searchQuery,
    sidebarCollapsed,
    pipelineBoardExpanded,
    isDarkMode,
    toggleDarkMode,
    themeMode,
    setThemeMode,
    settingsTab,
    setSettingsTab,
    previousTab,
    handleBackToWorkspace,
    operatorProfile,
    updateOperatorProfile,
    hustles,
    activeHustleId,
    activeHustle,
    leads,
    archivedLeads,
    archivedLoaded,
    archivedLoading,
    refreshArchivedLeads,
    selectedLeadId,
    selectedLead,
    stockPlan,
    sprintPlan,
    runs,
    copilotSuggestions,
    bufferHealthPct,
    loading,
    isBackendOffline,
    checkBackendHealth,
    toast,
    notify,
    closeToast,
    liveFeed,
    terminalLogs,
    activeTerminalJob,
    showPreviousRuns,
    latestPipelineStep,
    sortBy,
    sortOrder,
    filterMinFit,
    filterVerifiedOnly,
    dashScheduleFilter,
    sortPopoverOpen,
    filterPopoverOpen,
    draggingLeadId,
    dragOverStageId,
    cmdKOpen,
    cmdSearchQuery,
    settingsModalOpen,
    setSettingsModalOpen,
    newLeadModalOpen,
    logCallModalOpen,
    logCallLeadId,
    openLogCallModal,
    logReplyModalOpen,
    logReplyLeadId,
    openLogReplyModal,
    activeInboxLeadId,
    openInboxForLead,
    assistantOpen,
    assistantMode,
    assistantPrompt,
    assistantLoading,
    assistantHistory,
    setAssistantHistory,
    handleAskDoSubmit,
    handleAssistantUndo,
    loadAll,
    handleStageChange,
    handleUpdateLead,
    handleBatchStageChange,
    handleBatchArchive,
    handleApproveAndSend,
    handleTriggerRefill,
    handleDayModeChange,
    handleSyncBatchLinks,
    handleRunScout,
    handleRunAuditor,
    handleRunCloser,
    handleStopAutomation,
    isOutreachRunning,
    activeOutreachChannel,
    handleConfirmCommitment,
  ]);
  return <CRMContext.Provider value={value}>{children}</CRMContext.Provider>;
}

export * from "./useCRMSelectors";
