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

export function useCRMState() {
  const { isDarkMode, toggleDarkMode, themeMode, setThemeMode } = useTheme();

  // Data state
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);

  // Navigation & View state
  const [activeTab, setActiveTabRaw] = useState<CRMTab>("dashboard");
  const [previousTab, setPreviousTab] = useState<CRMTab>("dashboard");
  const [settingsTab, setSettingsTab] = useState<string>("blueprint");
  const [surface, setSurface] = useState<"management" | "cockpit">("management");
  const [cockpitTab, setCockpitTab] = useState<"attention" | "discovery" | "factory" | "outreach">("attention");
  const [activeInboxLeadId, setActiveInboxLeadId] = useState<number | null>(null);

  const [operatorProfile, setOperatorProfile] = useState<{
    name: string;
    role: string;
    initials: string;
    signoff: string;
  }>({
    name: "Ankur Tyagi",
    role: "CRM Architect",
    initials: "AT",
    signoff: "Ankur",
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem("personal_os_operator_profile");
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOperatorProfile(JSON.parse(saved));
      }
    } catch {
      // fallback
    }
  }, []);

  const updateOperatorProfile = useCallback(
    (updates: Partial<{ name: string; role: string; initials: string; signoff: string }>) => {
      setOperatorProfile((prev) => {
        const next = { ...prev, ...updates };
        try {
          localStorage.setItem("personal_os_operator_profile", JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  const setActiveTab = useCallback((tab: CRMTab) => {
    setActiveTabRaw((current) => {
      if (tab === "settings" && current !== "settings") {
        setPreviousTab(current);
      }
      return tab;
    });
    setSelectedLeadId(null);
  }, []);

  const handleBackToWorkspace = useCallback(() => {
    setActiveTabRaw(previousTab || (surface === "cockpit" ? "autopilot" : "dashboard"));
  }, [previousTab, surface]);
  const [globalAutomationEnabled, setGlobalAutomationEnabledState] = useState<boolean>(true);
  const [activeSmartView, setActiveSmartView] = useState<string>("all_active");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sidebarCollapsed, setSidebarCollapsedState] = useState<boolean>(false);
  const [pipelineBoardExpanded, setPipelineBoardExpanded] = useState<boolean>(true);

  // Defer any responsive / localStorage collapse check until after mount to guarantee deterministic SSR
  useEffect(() => {
    try {
      const saved = localStorage.getItem("crm_sidebar_collapsed");
      if (saved !== null) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSidebarCollapsedState(saved === "true");
        return;
      }
    } catch {}
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarCollapsedState(true);
    }
  }, []);

  const setSidebarCollapsed = useCallback<React.Dispatch<React.SetStateAction<boolean>>>((action) => {
    setSidebarCollapsedState((prev) => {
      const next = typeof action === "function" ? action(prev) : action;
      try {
        localStorage.setItem("crm_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  }, []);

  // Data state
  const [hustles, setHustles] = useState<Hustle[]>([]);
  const [activeHustleId, setActiveHustleId] = useState<number>(1);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [archivedLeads, setArchivedLeads] = useState<Lead[]>([]);
  const [archivedLoaded, setArchivedLoaded] = useState<boolean>(false);
  const [archivedLoading, setArchivedLoading] = useState<boolean>(false);
  const [stockPlan, setStockPlan] = useState<StockPlan | null>(null);
  const [sprintPlan, setSprintPlan] = useState<SprintPlan | null>(null);
  const [runs, setRuns] = useState<RunLog[]>([]);
  const [copilotSuggestions, setCopilotSuggestions] = useState<CopilotSuggestion[]>([]);
  const archivedReqIdRef = useRef<number>(0);

  // UI status
  const [loading, setLoading] = useState<boolean>(true);
  const [isBackendOffline, setIsBackendOffline] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Sorting & Filtering
  const [sortPopoverOpen, setSortPopoverOpen] = useState<boolean>(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<"fit" | "intent" | "deal" | "name" | "due">("fit");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [filterMinFit, setFilterMinFit] = useState<number>(0);
  const [filterVerifiedOnly, setFilterVerifiedOnly] = useState<boolean>(false);
  const [dashScheduleFilter, setDashScheduleFilter] = useState<"all" | "today" | "hot">("all");

  // Drag and Drop
  const [draggingLeadId, setDraggingLeadId] = useState<number | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<number | null>(null);

  // Modals
  const [cmdKOpen, setCmdKOpen] = useState<boolean>(false);
  const [cmdSearchQuery, setCmdSearchQuery] = useState<string>("");
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [newLeadModalOpen, setNewLeadModalOpen] = useState<boolean>(false);
  const [logCallModalOpen, setLogCallModalOpen] = useState<boolean>(false);
  const [logCallLeadId, setLogCallLeadId] = useState<number | null>(null);
  const [logReplyModalOpen, setLogReplyModalOpen] = useState<boolean>(false);
  const [logReplyLeadId, setLogReplyLeadId] = useState<number | null>(null);

  const openLogCallModal = useCallback((leadId: number) => {
    setLogCallLeadId(leadId);
    setLogCallModalOpen(true);
  }, []);

  const openLogReplyModal = useCallback((leadId: number) => {
    setLogReplyLeadId(leadId);
    setLogReplyModalOpen(true);
  }, []);

  const openInboxForLead = useCallback((leadId: number) => {
    setActiveInboxLeadId(leadId);
    setSelectedLeadId(null);
    setSurface("management");
    setActiveTab("inbox");
  }, [setActiveTab]);

  // Terminal state
  const [terminalLogs, setTerminalLogs] = useState<string[]>([
    "[SYSTEM] Unified Live Execution Terminal ready. Trigger 'Run Refill Batch Now', 'Verify Links', or any Sub-Agent (1. Scout / 2. Auditor / 3. Closer) to stream live logs here...",
  ]);
  const [activeTerminalJob, setActiveTerminalJob] = useState<string | null>(null);
  const [isOutreachRunning, setIsOutreachRunning] = useState<boolean>(false);
  const [activeOutreachChannel, setActiveOutreachChannel] = useState<"whatsapp" | "email" | "instagram" | null>(null);
  const [showPreviousRuns, setShowPreviousRuns] = useState<boolean>(false);
  const terminalContainerRef = useRef<HTMLDivElement | null>(null);
  const lastLogSeqRef = useRef<number>(0);

  // Assistant state
  const [assistantOpen, setAssistantOpen] = useState<boolean>(false);
  const [assistantMode, setAssistantMode] = useState<"ask" | "do">("ask");
  const [assistantPrompt, setAssistantPrompt] = useState<string>("");
  const [assistantLoading, setAssistantLoading] = useState<boolean>(false);
  const [assistantHistory, setAssistantHistory] = useState<AssistantHistoryItem[]>([]);

  const notify = useCallback((textOrError: string | Error | unknown, type: "ok" | "err" = "ok") => {
    let message = "";
    if (typeof textOrError === "string") {
      message = textOrError;
    } else if (textOrError instanceof ApiError) {
      message = textOrError.code ? `[${textOrError.code}] ${textOrError.message}` : textOrError.message;
      if (textOrError.requestId) {
        message += ` (Ref: ${textOrError.requestId.slice(-6)})`;
      }
    } else if (textOrError instanceof Error) {
      message = textOrError.message;
    } else {
      message = String(textOrError || "An unexpected error occurred");
    }
    setToast({ text: message, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const closeToast = useCallback(() => {
    setToast(null);
  }, []);

  return {
    selectedLeadId, setSelectedLeadId, activeTab, setActiveTabRaw, previousTab, setPreviousTab, settingsTab, setSettingsTab, surface, setSurface, cockpitTab, setCockpitTab, activeInboxLeadId, setActiveInboxLeadId, operatorProfile, setOperatorProfile, globalAutomationEnabled, setGlobalAutomationEnabledState, activeSmartView, setActiveSmartView, searchQuery, setSearchQuery, sidebarCollapsed, setSidebarCollapsedState, pipelineBoardExpanded, setPipelineBoardExpanded, hustles, setHustles, activeHustleId, setActiveHustleId, leads, setLeads, archivedLeads, setArchivedLeads, archivedLoaded, setArchivedLoaded, archivedLoading, setArchivedLoading, stockPlan, setStockPlan, sprintPlan, setSprintPlan, runs, setRuns, copilotSuggestions, setCopilotSuggestions, loading, setLoading, isBackendOffline, setIsBackendOffline, toast, setToast, sortPopoverOpen, setSortPopoverOpen, filterPopoverOpen, setFilterPopoverOpen, sortBy, setSortBy, sortOrder, setSortOrder, filterMinFit, setFilterMinFit, filterVerifiedOnly, setFilterVerifiedOnly, dashScheduleFilter, setDashScheduleFilter, draggingLeadId, setDraggingLeadId, dragOverStageId, setDragOverStageId, cmdKOpen, setCmdKOpen, cmdSearchQuery, setCmdSearchQuery, settingsModalOpen, setSettingsModalOpen, newLeadModalOpen, setNewLeadModalOpen, logCallModalOpen, setLogCallModalOpen, logCallLeadId, setLogCallLeadId, logReplyModalOpen, setLogReplyModalOpen, logReplyLeadId, setLogReplyLeadId, terminalLogs, setTerminalLogs, activeTerminalJob, setActiveTerminalJob, isOutreachRunning, setIsOutreachRunning, activeOutreachChannel, setActiveOutreachChannel, showPreviousRuns, setShowPreviousRuns, assistantOpen, setAssistantOpen, assistantMode, setAssistantMode, assistantPrompt, setAssistantPrompt, assistantLoading, setAssistantLoading, assistantHistory, setAssistantHistory, updateOperatorProfile, setActiveTab, handleBackToWorkspace, setSidebarCollapsed, archivedReqIdRef, openLogCallModal, openLogReplyModal, openInboxForLead, terminalContainerRef, lastLogSeqRef, notify, closeToast,
  };
}
