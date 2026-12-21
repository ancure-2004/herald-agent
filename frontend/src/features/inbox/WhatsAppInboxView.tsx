"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Phone,
  PlusCircle,
  ArrowLeft,
  PanelRightOpen,
} from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { messagesApi } from "@/api/messagesApi";
import { Lead } from "@/types";
import { LeadDetailContent } from "@/features/modals/LeadDetailModal";
import { InboxThreadList } from "./InboxThreadList";
import { InboxChatMessages } from "./InboxChatMessages";
import { InboxComposer, ReplySuggestion } from "./InboxComposer";

const getLeadLatestActivity = (lead: Lead): number => {
  let latestTime = 0;
  const messages = lead.messages || [];
  for (const m of messages) {
    const t = new Date(m.created_at).getTime();
    if (!isNaN(t) && t > latestTime) {
      latestTime = t;
    }
  }
  const lastMsgAt = (lead as any).last_message_at ? new Date((lead as any).last_message_at).getTime() : 0;
  const updatedAt = lead.updated_at ? new Date(lead.updated_at).getTime() : 0;
  const createdAt = lead.created_at ? new Date(lead.created_at).getTime() : 0;
  return Math.max(latestTime, !isNaN(lastMsgAt) ? lastMsgAt : 0, !isNaN(updatedAt) ? updatedAt : 0, !isNaN(createdAt) ? createdAt : 0);
};

export function WhatsAppInboxView() {
  const {
    leads,
    activeInboxLeadId,
    setActiveInboxLeadId,
    sidebarCollapsed,
    setSidebarCollapsed,
    globalAutomationEnabled,
    openLogReplyModal,
    openLogCallModal,
    loadAll,
    notify,
  } = useCRM();

  const [searchFilter, setSearchFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "unreplied" | "followup" | "replied">("all");
  const [composerText, setComposerText] = useState<string>("");
  const [localAutomation, setLocalAutomation] = useState<boolean>(globalAutomationEnabled);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState<boolean>(false);
  const [aiSuggestions, setAiSuggestions] = useState<ReplySuggestion[]>([]);

  // On-demand AI Replies popover state & click-outside ref
  const [showAiPopover, setShowAiPopover] = useState<boolean>(false);
  const aiPopoverRef = useRef<HTMLDivElement>(null);

  // Close AI Replies popover on outside click or Escape key
  useEffect(() => {
    if (!showAiPopover) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (aiPopoverRef.current && !aiPopoverRef.current.contains(e.target as Node)) {
        setShowAiPopover(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowAiPopover(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showAiPopover]);

  // Side-by-side docked Lead Card & sidebar auto-collapse tracking
  const [isLeadCardDocked, setIsLeadCardDocked] = useState<boolean>(false);
  const prevSidebarCollapsedRef = useRef<boolean | null>(null);

  const handleToggleDockedLeadCard = () => {
    if (!isLeadCardDocked) {
      prevSidebarCollapsedRef.current = sidebarCollapsed;
      setSidebarCollapsed(true);
      setIsLeadCardDocked(true);
    } else {
      handleCloseDockedLeadCard();
    }
  };

  const handleCloseDockedLeadCard = () => {
    setIsLeadCardDocked(false);
    if (prevSidebarCollapsedRef.current !== null) {
      setSidebarCollapsed(prevSidebarCollapsedRef.current);
      prevSidebarCollapsedRef.current = null;
    }
  };

  // Restore sidebar state if unmounted while docked Lead Card is open
  useEffect(() => {
    return () => {
      if (prevSidebarCollapsedRef.current !== null) {
        setSidebarCollapsed(prevSidebarCollapsedRef.current);
      }
    };
  }, [setSidebarCollapsed]);

  // Local thread state decoupled from global modal selectedLeadId
  const [activeThreadLeadId, setActiveThreadLeadId] = useState<number | null>(
    () => activeInboxLeadId || leads[0]?.id || null
  );
  const [mobileViewingThread, setMobileViewingThread] = useState<boolean>(Boolean(activeInboxLeadId));

  // Sync with activeInboxLeadId from context
  useEffect(() => {
    if (activeInboxLeadId) {
      setActiveThreadLeadId(activeInboxLeadId);
      setMobileViewingThread(true);
    }
  }, [activeInboxLeadId]);

  // Sync local automation default with global
  useEffect(() => {
    setLocalAutomation(globalAutomationEnabled);
  }, [globalAutomationEnabled]);

  // Filter & sort leads for left list (WhatsApp latest-activity sorting)
  const filteredLeads = useMemo(() => {
    const list = leads.filter((lead) => {
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase();
        const matchesName = lead.name.toLowerCase().includes(q);
        const matchesDoc = (lead.doctor_name || "").toLowerCase().includes(q);
        const matchesLoc = (lead.locality || "").toLowerCase().includes(q);
        const matchesPhone = (lead.primary_phone || "").includes(q);
        if (!matchesName && !matchesDoc && !matchesLoc && !matchesPhone) return false;
      }

      if (statusFilter === "unreplied") {
        const lastMsg = lead.messages && lead.messages[lead.messages.length - 1];
        const isInboundLast = lastMsg?.direction === "inbound";
        return isInboundLast || (lead as any).needs_followup;
      }
      if (statusFilter === "followup") {
        return (lead as any).needs_followup || lead.stage_id === 3;
      }
      if (statusFilter === "replied") {
        return lead.stage_id >= 4;
      }

      return true;
    });

    return list.sort((a, b) => getLeadLatestActivity(b) - getLeadLatestActivity(a));
  }, [leads, searchFilter, statusFilter]);

  const activeLead = useMemo(() => {
    return leads.find((l) => l.id === activeThreadLeadId) || filteredLeads[0] || leads[0] || null;
  }, [leads, activeThreadLeadId, filteredLeads]);

  useEffect(() => {
    if (!activeThreadLeadId && filteredLeads.length > 0) {
      setActiveThreadLeadId(filteredLeads[0].id);
    }
  }, [activeThreadLeadId, filteredLeads]);

  // Auto scroll chat to bottom
  const chatScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeLead?.messages, activeLead?.id]);

  // Fetch AI Reply Suggestions when triggered by user
  const fetchSuggestions = async (leadId: number) => {
    setLoadingSuggestions(true);
    try {
      const res = await messagesApi.getReplySuggestions(leadId);
      if (res.suggestions && res.suggestions.length > 0) {
        setAiSuggestions(res.suggestions);
      } else {
        setAiSuggestions([]);
      }
    } catch (err: any) {
      const isNotConfigured = err?.status === 503 || String(err?.message || "").includes("ai_not_configured");
      if (isNotConfigured) {
        notify("AI provider not configured. Please configure an AI provider in Settings.", "err");
      } else {
        notify(err instanceof Error ? err.message : "Failed to generate AI suggestions", "err");
      }
      setAiSuggestions([]);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  useEffect(() => {
    setShowAiPopover(false);
    setAiSuggestions([]);
  }, [activeLead?.id]);

  const handleToggleAiPopover = () => {
    if (!showAiPopover) {
      setShowAiPopover(true);
      if (activeLead?.id && aiSuggestions.length === 0 && !loadingSuggestions) {
        fetchSuggestions(activeLead.id);
      }
    } else {
      setShowAiPopover(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!composerText.trim() || !activeLead) return;

    const messageText = composerText.trim();
    setIsSending(true);

    try {
      const payload = {
        text: messageText,
        channel: "whatsapp",
        automation: localAutomation,
      };

      const res = await messagesApi.send(activeLead.id, payload);

      if (!localAutomation && res.wa_url) {
        window.open(res.wa_url, "_blank");
        notify("Opened WhatsApp with prefilled message & logged as sent manually", "ok");
      } else {
        notify(
          localAutomation
            ? "Sending message now via WhatsApp automation..."
            : "Message queued for autonomous Playwright dispatcher",
          "ok"
        );
      }

      setComposerText("");
      await loadAll();
    } catch (err: any) {
      notify(err.message || "Failed to send message", "err");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="h-full flex flex-col sm:flex-row gap-4 overflow-hidden text-slate-900 dark:text-zinc-100">
      <InboxThreadList
        filteredLeads={filteredLeads}
        activeLead={activeLead}
        searchFilter={searchFilter}
        setSearchFilter={setSearchFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        mobileViewingThread={mobileViewingThread}
        onSelectLead={(leadId) => {
          setActiveThreadLeadId(leadId);
          setMobileViewingThread(true);
        }}
      />

      {/* 2. CENTER ACTIVE THREAD PANEL: WhatsApp Conversation */}
      <div className={`flex-1 flex flex-col rounded-3xl bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#27272A] shadow-sm overflow-hidden min-w-0 ${mobileViewingThread ? "flex" : "hidden sm:flex"}`}>
        {activeLead ? (
          <>
            {/* 2A. CLEAN MONOCHROME CHAT HEADER */}
            <div className="px-4 py-3 border-b border-slate-100 dark:border-[#27272A] flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-[#27272A]/20 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileViewingThread(false)}
                  className="sm:hidden p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Back to conversations"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                {/* Neutral Charcoal Monogram */}
                <div className="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                  {activeLead.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleDockedLeadCard}
                      className="text-sm font-bold text-zinc-900 dark:text-white hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors truncate text-left cursor-pointer"
                      title="Click to toggle Lead Card side-by-side"
                    >
                      {activeLead.name}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    <span className="font-medium text-slate-700 dark:text-zinc-300">{activeLead.doctor_name || "Doctor"}</span>
                    <span>•</span>
                    <span className="font-mono">{activeLead.primary_phone || "No phone"}</span>
                    <span>•</span>
                    <span>{activeLead.locality || "Delhi NCR"}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons: Unified Neutral Palette */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleDockedLeadCard}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                    isLeadCardDocked
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-900 dark:border-zinc-100 shadow-xs"
                      : "bg-white hover:bg-slate-50 dark:bg-[#27272A] dark:hover:bg-slate-750 text-zinc-700 dark:text-zinc-200 border-slate-200/80 dark:border-[#3F3F46]"
                  }`}
                  title={isLeadCardDocked ? "Close docked Lead Card" : "Open Lead Card docked side-by-side"}
                >
                  <PanelRightOpen className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isLeadCardDocked ? "Hide Lead Card" : "Lead Card"}</span>
                  <span className="sm:hidden">Card</span>
                </button>

                <button
                  type="button"
                  onClick={() => openLogReplyModal(activeLead.id)}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium bg-white hover:bg-slate-50 dark:bg-[#27272A] dark:hover:bg-slate-750 border border-slate-200/80 dark:border-[#3F3F46] text-zinc-700 dark:text-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Log Customer Reply</span>
                  <span className="md:hidden">Log Reply</span>
                </button>

                <button
                  type="button"
                  onClick={() => openLogCallModal(activeLead.id)}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium bg-white hover:bg-slate-50 dark:bg-[#27272A] dark:hover:bg-slate-750 border border-slate-200/80 dark:border-[#3F3F46] text-zinc-700 dark:text-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Log Call</span>
                </button>
              </div>
            </div>

            <InboxChatMessages activeLead={activeLead} chatScrollRef={chatScrollRef} />

            <InboxComposer
              activeLead={activeLead}
              composerText={composerText}
              setComposerText={setComposerText}
              localAutomation={localAutomation}
              setLocalAutomation={setLocalAutomation}
              isSending={isSending}
              isLeadCardDocked={isLeadCardDocked}
              showAiPopover={showAiPopover}
              setShowAiPopover={setShowAiPopover}
              aiPopoverRef={aiPopoverRef}
              loadingSuggestions={loadingSuggestions}
              aiSuggestions={aiSuggestions}
              onToggleAiPopover={handleToggleAiPopover}
              onFetchSuggestions={fetchSuggestions}
              onSendMessage={handleSendMessage}
            />
          </>
        ) : (
          <div className="h-full flex items-center justify-center p-8 text-center text-slate-400 text-sm">
            Select a conversation from the left to start messaging.
          </div>
        )}
      </div>

      {/* RIGHTMOST DOCKED PANEL: Side-by-Side Lead Card */}
      {isLeadCardDocked && activeLead && (
        <div className="w-full sm:w-[420px] md:w-[450px] lg:w-[460px] shrink-0 h-full flex flex-col rounded-3xl bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#27272A] shadow-sm overflow-hidden animate-in slide-in-from-right duration-200">
          <LeadDetailContent lead={activeLead} onClose={handleCloseDockedLeadCard} isDocked={true} />
        </div>
      )}
    </div>
  );
}
