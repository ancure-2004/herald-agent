"use client";

import React, { createContext, useCallback, useEffect, useMemo } from "react";
import { autopilotApi } from "@/api";
import { useTheme } from "@/hooks/useTheme";
import { useSSEEvents } from "@/hooks/useSSEEvents";
import { useLeadMutations } from "@/hooks/useLeadMutations";
import {
} from "@/types";

import type {
  CRMTab, CRMContextType, } from "./CRMContextTypes";
export type { CRMTab, CRMContextType };

import { useCRMState } from "./useCRMState";
import { useCRMData } from "./useCRMData";
import { useCRMOperations } from "./useCRMOperations";

export const CRMContext = createContext<CRMContextType | undefined>(undefined);

export function CRMProvider({ children }: { children: React.ReactNode }) {
  const { isDarkMode, toggleDarkMode, themeMode, setThemeMode } = useTheme();
  const state = useCRMState();
  const {
    selectedLeadId, setSelectedLeadId, activeTab, previousTab, settingsTab, setSettingsTab, surface, setSurface, cockpitTab, setCockpitTab, activeInboxLeadId, setActiveInboxLeadId, operatorProfile, globalAutomationEnabled, activeSmartView, setActiveSmartView, searchQuery, setSearchQuery, sidebarCollapsed, pipelineBoardExpanded, setPipelineBoardExpanded, hustles, activeHustleId, setActiveHustleId, leads, setLeads, archivedLeads, setArchivedLeads, archivedLoaded, archivedLoading, stockPlan, sprintPlan, runs, copilotSuggestions, loading, isBackendOffline, toast, sortPopoverOpen, setSortPopoverOpen, filterPopoverOpen, setFilterPopoverOpen, sortBy, setSortBy, sortOrder, setSortOrder, filterMinFit, setFilterMinFit, filterVerifiedOnly, setFilterVerifiedOnly, dashScheduleFilter, setDashScheduleFilter, draggingLeadId, setDraggingLeadId, dragOverStageId, setDragOverStageId, cmdKOpen, setCmdKOpen, cmdSearchQuery, setCmdSearchQuery, settingsModalOpen, setSettingsModalOpen, newLeadModalOpen, setNewLeadModalOpen, logCallModalOpen, setLogCallModalOpen, logCallLeadId, setLogCallLeadId, logReplyModalOpen, setLogReplyModalOpen, logReplyLeadId, setLogReplyLeadId, terminalLogs, setTerminalLogs, activeTerminalJob, setActiveTerminalJob, isOutreachRunning, setIsOutreachRunning, activeOutreachChannel, setActiveOutreachChannel, showPreviousRuns, setShowPreviousRuns, assistantOpen, setAssistantOpen, assistantMode, setAssistantMode, assistantPrompt, setAssistantPrompt, assistantLoading, assistantHistory, setAssistantHistory, updateOperatorProfile, setActiveTab, handleBackToWorkspace, setSidebarCollapsed, openLogCallModal, openLogReplyModal, openInboxForLead, terminalContainerRef, notify, closeToast,
  } = state;

  const {
    checkBackendHealth, toggleGlobalAutomation, setGlobalAutomationEnabled,
    appendTerminalLines, syncTerminalLogs, loadAll, refreshArchivedLeads,
    activeHustle, bufferHealthPct, selectedLead,
  } = useCRMData(state);

  const onOutreachChange = useCallback((running: boolean, channel: "whatsapp" | "email" | "instagram" | null) => {
    setIsOutreachRunning(running);
    setActiveOutreachChannel(channel);
  }, [setActiveOutreachChannel, setIsOutreachRunning]);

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
  }, [activeHustleId, setActiveOutreachChannel, setIsOutreachRunning]);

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
    appendTerminalLines,
    setActiveHustleId,
    setActiveInboxLeadId,
    setActiveSmartView,
    setActiveTerminalJob,
    setArchivedLeads,
    setAssistantMode,
    setAssistantOpen,
    setAssistantPrompt,
    setCmdKOpen,
    setCmdSearchQuery,
    setCockpitTab,
    setDashScheduleFilter,
    setDragOverStageId,
    setDraggingLeadId,
    setFilterMinFit,
    setFilterPopoverOpen,
    setFilterVerifiedOnly,
    setLeads,
    setLogCallLeadId,
    setLogCallModalOpen,
    setLogReplyLeadId,
    setLogReplyModalOpen,
    setNewLeadModalOpen,
    setPipelineBoardExpanded,
    setSearchQuery,
    setSelectedLeadId,
    setShowPreviousRuns,
    setSidebarCollapsed,
    setSortBy,
    setSortOrder,
    setSortPopoverOpen,
    setSurface,
    setTerminalLogs,
    syncTerminalLogs,
    terminalContainerRef,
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
