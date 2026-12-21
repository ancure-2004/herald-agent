/* eslint-disable @typescript-eslint/no-explicit-any */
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

export interface ToastState {
  type: "ok" | "err";
  text: string;
}

export interface AssistantHistoryItem {
  id: string;
  mode: string;
  prompt: string;
  reply: string;
  citations?: Array<{ id: string; doc_type: string; lead_id?: number; snippet: string; rrf_score?: number }>;
  executed_actions?: Array<{ tool: string; badge?: string; result?: any; error?: string }>;
  pending_confirmation?: Array<{
    requires_confirmation: boolean;
    status: string;
    lead_id: number;
    lead_name: string;
    doctor_name?: string;
    channel: string;
    recipient?: string;
    draft_text: string;
    message: string;
  }>;
  matched_leads: Array<{
    id: number;
    name: string;
    doctor: string;
    locality: string;
    stage_id: number;
    fit_score: number;
    intent_score: number;
    phone: string | null;
  }>;
  undo_available: boolean;
  undo_id: string | null;
  undone?: boolean;
}

export type CRMTab =
  | MainTab
  | "inbox"
  | "calls"
  | "discovery"
  | "building"
  | "outreach"
  | "cockpit_overview"
  | "cockpit_followup"
  | "cockpit_unreplied"
  | "cockpit_actions"
  | "cockpit_calls";

export interface CRMContextType {
  // Navigation & View
  activeTab: CRMTab;
  setActiveTab: (tab: CRMTab) => void;
  surface: "management" | "cockpit";
  setSurface: (surface: "management" | "cockpit") => void;
  cockpitTab: "attention" | "discovery" | "factory" | "outreach";
  setCockpitTab: (tab: "attention" | "discovery" | "factory" | "outreach") => void;
  globalAutomationEnabled: boolean;
  toggleGlobalAutomation: () => Promise<void>;
  setGlobalAutomationEnabled: (enabled: boolean) => Promise<void>;
  activeSmartView: string;
  setActiveSmartView: (view: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  pipelineBoardExpanded: boolean;
  setPipelineBoardExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  isDarkMode: boolean;
  toggleDarkMode: (event?: React.MouseEvent | MouseEvent) => void;
  themeMode: "light" | "dark" | "system";
  setThemeMode: (mode: "light" | "dark" | "system", event?: React.MouseEvent | MouseEvent) => void;

  // Settings Center & Profile
  settingsTab: string;
  setSettingsTab: (tab: string) => void;
  previousTab: CRMTab;
  handleBackToWorkspace: () => void;
  operatorProfile: {
    name: string;
    role: string;
    initials: string;
    signoff: string;
  };
  updateOperatorProfile: (profile: Partial<{ name: string; role: string; initials: string; signoff: string }>) => void;

  // Data
  hustles: Hustle[];
  activeHustleId: number;
  setActiveHustleId: (id: number) => void;
  activeHustle: Hustle | null;
  leads: Lead[];
  setLeads: React.Dispatch<React.SetStateAction<Lead[]>>;
  archivedLeads: Lead[];
  setArchivedLeads: React.Dispatch<React.SetStateAction<Lead[]>>;
  archivedLoaded: boolean;
  archivedLoading: boolean;
  refreshArchivedLeads: () => Promise<void>;
  selectedLeadId: number | null;
  setSelectedLeadId: (id: number | null) => void;
  selectedLead: Lead | null;
  stockPlan: StockPlan | null;
  sprintPlan: SprintPlan | null;
  runs: RunLog[];
  copilotSuggestions: CopilotSuggestion[];
  bufferHealthPct: number;
  loading: boolean;
  isBackendOffline: boolean;
  checkBackendHealth: () => Promise<boolean>;
  toast: ToastState | null;
  notify: (textOrError: string | Error | unknown, type?: "ok" | "err") => void;
  closeToast: () => void;

  // Real-time & Terminal
  liveFeed: string[];
  terminalLogs: string[];
  setTerminalLogs: React.Dispatch<React.SetStateAction<string[]>>;
  activeTerminalJob: string | null;
  setActiveTerminalJob: (job: string | null) => void;
  appendTerminalLines: (lines: string[]) => void;
  syncTerminalLogs: () => Promise<void>;
  showPreviousRuns: boolean;
  setShowPreviousRuns: React.Dispatch<React.SetStateAction<boolean>>;
  terminalContainerRef: React.RefObject<HTMLDivElement | null>;
  latestPipelineStep: PipelineStepEvent | null;

  // Sorting & Filtering
  sortBy: "fit" | "intent" | "deal" | "name" | "due";
  setSortBy: (s: "fit" | "intent" | "deal" | "name" | "due") => void;
  sortOrder: "asc" | "desc";
  setSortOrder: (o: "asc" | "desc") => void;
  filterMinFit: number;
  setFilterMinFit: (n: number) => void;
  filterVerifiedOnly: boolean;
  setFilterVerifiedOnly: (b: boolean) => void;
  dashScheduleFilter: "all" | "today" | "hot";
  setDashScheduleFilter: (f: "all" | "today" | "hot") => void;
  sortPopoverOpen: boolean;
  setSortPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  filterPopoverOpen: boolean;
  setFilterPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;

  // Drag and Drop
  draggingLeadId: number | null;
  setDraggingLeadId: (id: number | null) => void;
  dragOverStageId: number | null;
  setDragOverStageId: (id: number | null) => void;

  // Modals
  cmdKOpen: boolean;
  setCmdKOpen: React.Dispatch<React.SetStateAction<boolean>>;
  cmdSearchQuery: string;
  setCmdSearchQuery: (q: string) => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  newLeadModalOpen: boolean;
  setNewLeadModalOpen: (b: boolean) => void;
  logCallModalOpen: boolean;
  setLogCallModalOpen: (b: boolean) => void;
  logCallLeadId: number | null;
  setLogCallLeadId: (id: number | null) => void;
  openLogCallModal: (leadId: number) => void;
  logReplyModalOpen: boolean;
  setLogReplyModalOpen: (b: boolean) => void;
  logReplyLeadId: number | null;
  setLogReplyLeadId: (id: number | null) => void;
  openLogReplyModal: (leadId: number) => void;
  activeInboxLeadId: number | null;
  setActiveInboxLeadId: (id: number | null) => void;
  openInboxForLead: (leadId: number) => void;

  // Assistant Drawer
  assistantOpen: boolean;
  setAssistantOpen: (b: boolean) => void;
  assistantMode: "ask" | "do";
  setAssistantMode: (m: "ask" | "do") => void;
  assistantPrompt: string;
  setAssistantPrompt: (p: string) => void;
  assistantLoading: boolean;
  assistantHistory: AssistantHistoryItem[];
  setAssistantHistory: React.Dispatch<React.SetStateAction<AssistantHistoryItem[]>>;
  handleAskDoSubmit: (e: React.FormEvent) => Promise<void>;
  handleAssistantUndo: (undoId: string | null, entryId: string) => Promise<void>;

  // Handlers
  loadAll: () => Promise<void>;
  handleStageChange: (lead: Lead, newStageId: number) => Promise<void>;
  handleUpdateLead: (leadId: number, updates: Partial<Lead>) => Promise<void>;
  handleBatchStageChange: (leadIds: number[], newStageId: number) => Promise<void>;
  handleBatchArchive: (leadIds: number[], archive?: boolean) => Promise<void>;
  handleApproveAndSend: (lead: Lead) => Promise<void>;
  handleTriggerRefill: (batchSize?: number, testingMode?: boolean, locality?: string) => Promise<void>;
  handleDayModeChange: (mode: "normal" | "away" | "off") => Promise<void>;
  handleSyncBatchLinks: () => Promise<void>;
  handleRunScout: () => Promise<void>;
  handleRunAuditor: (recordVideo?: boolean) => Promise<void>;
  handleRunCloser: (channel: "whatsapp" | "instagram" | "email", dryRun?: boolean, clinicId?: number, batchId?: string) => Promise<void>;
  handleStopAutomation: () => Promise<void>;
  isOutreachRunning: boolean;
  activeOutreachChannel: "whatsapp" | "email" | "instagram" | null;
  handleConfirmCommitment: (commitmentId: number) => Promise<void>;
}

const CRMContext = createContext<CRMContextType | null>(null);


