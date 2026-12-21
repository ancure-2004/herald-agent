"use client";

import React, { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { Select } from "@/components/ui/Select";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Layers,
  Mail,
  MessageCircle,
  Play,
  RefreshCw,
  RotateCw,
  Send,
  Square,
  Sparkles,
  Search,
  Copy,
  Save,
  Phone,
  Video,
  RotateCcw,
  Link2,
} from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { apiFetch } from "@/lib/api/client";
import { autopilotApi } from "@/api/autopilotApi";
import { OutreachConsole } from "./outreach/OutreachConsole";
import {
  BatchInfo,
  BatchMeta,
  BatchClinic,
  ChannelKey,
  QueueFilter,
  getOldestBatchId,
  postJson,
} from "./outreachHubHelpers";
import { OutreachHubWorkspace } from "./OutreachHubWorkspace";
import { OutreachHubQueuePanel } from "./OutreachHubQueuePanel";
import { OutreachHubLauncherBar } from "./OutreachHubLauncherBar";
import { useOutreachHubActions } from "./useOutreachHubActions";
import { useOutreachHubBatches } from "./useOutreachHubBatches";

export function OutreachHubSubpage() {
  const {
    stockPlan,
    notify,
    handleRunCloser,
    activeHustleId,
    activeHustle,
    setSelectedLeadId,
    isOutreachRunning,
    activeOutreachChannel,
    handleStopAutomation,
  } = useCRM();

  const dryRunMode = activeHustle?.channel_limits?.dry_run !== false;

  const {
    batchMeta,
    selectedBatchId,
    setSelectedBatchId,
    batchLoading,
    rebalancing,
    batchClinics,
    channelTab,
    setChannelTab,
    hubMode,
    setHubMode,
    selectedClinicId,
    setSelectedClinicId,
    queueSearch,
    setQueueSearch,
    queueFilter,
    setQueueFilter,
    editPhone,
    setEditPhone,
    editWaMsg1,
    setEditWaMsg1,
    editWaMsg2,
    setEditWaMsg2,
    savingDeck,
    setSavingDeck,
    togglingSent,
    setTogglingSent,
    fetchBatchMeta,
    fetchBatchClinics,
    handleRebalance,
    displayedBatchOptions,
    handleSwitchToFollowup,
  } = useOutreachHubBatches({ activeHustleId, isOutreachRunning, notify });

  const activeBatchInfo = batchMeta?.batches.find((b) => b.batch_id === selectedBatchId) ?? null;
  const effectiveBatchId = selectedBatchId ?? (displayedBatchOptions.length ? displayedBatchOptions[0].value : undefined);

  // Dynamic next clinic targets
  const nextWaClinic = useMemo<BatchClinic | null>(() => {
    const unsent = batchClinics.filter((c) => !c.is_sent);
    return unsent.find((c) => c.primary_phone || c.phone) ?? unsent[0] ?? null;
  }, [batchClinics]);

  const nextEmailClinic = useMemo<BatchClinic | null>(() => {
    const unsent = batchClinics.filter((c) => !c.is_sent);
    return unsent.find((c) => c.email) ?? unsent[0] ?? null;
  }, [batchClinics]);

  const nextIgClinic = useMemo<BatchClinic | null>(() => {
    const unsent = batchClinics.filter((c) => !c.is_sent);
    return unsent.find((c) => c.ig_handle) ?? unsent[0] ?? null;
  }, [batchClinics]);

  const batchPrefix = effectiveBatchId ?? "BATCH-??";

  const queueTitle = useMemo(() => {
    if (!effectiveBatchId) return "Batch Queue";
    const numMatch = effectiveBatchId.match(/(\d+)/);
    if (numMatch) {
      return `Batch ${parseInt(numMatch[1], 10)} Queue`;
    }
    return `${effectiveBatchId} Queue`;
  }, [effectiveBatchId]);

  const waTargetLabel = useMemo(() => {
    if (batchClinics.length === 0) return `${batchPrefix} · No clinics`;
    if (!nextWaClinic) return `${batchPrefix} · All Sent ✓`;
    return `${batchPrefix} · ${nextWaClinic.name}`;
  }, [batchClinics, nextWaClinic, batchPrefix]);

  const emailTargetLabel = useMemo(() => {
    if (batchClinics.length === 0) return `${batchPrefix} · No clinics`;
    if (!nextEmailClinic) return `${batchPrefix} · All Sent ✓`;
    return `${batchPrefix} · ${nextEmailClinic.name}`;
  }, [batchClinics, nextEmailClinic, batchPrefix]);

  const igTargetLabel = useMemo(() => {
    if (batchClinics.length === 0) return `${batchPrefix} · No clinics`;
    if (!nextIgClinic) return `${batchPrefix} · All Sent ✓`;
    if (nextIgClinic.ig_handle) {
      const handle = nextIgClinic.ig_handle.replace(/^@/, "");
      return `${batchPrefix} · @${handle}`;
    }
    return `${batchPrefix} · ${nextIgClinic.name}`;
  }, [batchClinics, nextIgClinic, batchPrefix]);

  // Telemetry counts
  const waSent = stockPlan?.today_channel_sends?.whatsapp ?? 0;
  const waLimit = stockPlan?.channel_limits?.whatsapp ?? 0;
  const waPct = Math.min(100, Math.round((waSent / (waLimit || 1)) * 100));

  const emailSent = stockPlan?.today_channel_sends?.email ?? 0;
  const emailLimit = stockPlan?.channel_limits?.email ?? 0;
  const emailPct = Math.min(100, Math.round((emailSent / (emailLimit || 1)) * 100));

  const igSent = stockPlan?.today_channel_sends?.instagram ?? 0;
  const igLimit = stockPlan?.channel_limits?.instagram ?? 0;
  const igPct = Math.min(100, Math.round((igSent / (igLimit || 1)) * 100));

  const selectedClinic = useMemo<BatchClinic | null>(
    () => batchClinics.find((c) => c.id === selectedClinicId) ?? null,
    [batchClinics, selectedClinicId]
  );

  // Helper to determine if a clinic is due for follow-up (3.4)
  const isClinicDueFollowup = useCallback((c: BatchClinic) => {
    if (c.stage_slug === "viewed_demo" || c.stage_slug === "replied") return true;
    if (c.needs_followup) return true;
    const nowTs = Date.now();
    if (c.next_followup_at && new Date(c.next_followup_at).getTime() <= nowTs) return true;
    if (c.next_action_due_at && new Date(c.next_action_due_at).getTime() <= nowTs) return true;
    // If pitch was already sent, it's in the follow-up flow
    return Boolean(c.is_sent);
  }, []);

  // Simplified queue filter: Outreach vs Follow-Up switcher + search/status
  const filteredClinics = useMemo<BatchClinic[]>(() => {
    const q = queueSearch.trim().toLowerCase();
    return batchClinics.filter((c) => {
      // In outreach mode: show ONLY demo-ready leads (do not show unbuilt discovered leads with no video)
      if (hubMode === "outreach") {
        const isDemoReady = c.stage_slug !== "discovered" || c.has_video || Boolean(c.video_file_path);
        if (!isDemoReady) return false;
      }

      // 3.4 Switcher filter:
      if (hubMode === "followup") {
        if (!isClinicDueFollowup(c)) return false;
      }

      if (queueFilter === "sent" && !c.is_sent) return false;
      if (queueFilter === "unsent" && c.is_sent) return false;
      if (!q) return true;
      const haystack = [c.name, c.doctor, c.locality, c.primary_phone, c.phone, c.ig_handle]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [batchClinics, queueSearch, queueFilter, hubMode, isClinicDueFollowup]);

  const syncDeckFrom = useCallback((c: BatchClinic) => {
    setEditPhone(c.primary_phone || c.phone || "");
    if (hubMode === "followup") {
      const doc = c.doctor ? (c.doctor.startsWith("Dr.") ? c.doctor : `Dr. ${c.doctor}`) : "Doctor";
      const fupMsg1 = `Namaste ${doc} Ji,\n\nDid you get a chance to check the 3 custom mobile preview designs we built for ${c.name}?`;
      const fupMsg2 = `A quick link to view them again: ${c.demo_url || `http://localhost:3001/demo/${c.slug}`}\n\nLet us know if you'd prefer any tweaks or have a favorite layout!`;
      setEditWaMsg1(c.wa_msg1 ? c.wa_msg1 : fupMsg1);
      setEditWaMsg2(c.wa_msg2 ? c.wa_msg2 : fupMsg2);
    } else {
      setEditWaMsg1(c.wa_msg1 || "");
      setEditWaMsg2(c.wa_msg2 || "");
    }
  }, [hubMode]);

  // Auto-select first clinic when batch or filtered clinics load
  useEffect(() => {
    if (filteredClinics.length === 0) {
      setSelectedClinicId(null);
      return;
    }
    setSelectedClinicId((prev) =>
      prev !== null && filteredClinics.some((c) => c.id === prev) ? prev : filteredClinics[0].id
    );
  }, [filteredClinics]);

  useEffect(() => {
    if (selectedClinic) syncDeckFrom(selectedClinic);
  }, [selectedClinicId, selectedClinic, syncDeckFrom]);

  const {
    copyText,
    saveContact,
    saveMessages,
    handleOpenWhatsApp,
    handleCopyVideo,
    handleCopyMessage2,
    handleMarkSentAndAdvance,
    handleSimulateSend,
  } = useOutreachHubActions({
    selectedClinic,
    filteredClinics,
    effectiveBatchId,
    editPhone,
    editWaMsg1,
    editWaMsg2,
    dryRunMode,
    setSavingDeck,
    setTogglingSent,
    setSelectedClinicId,
    fetchBatchClinics,
    handleRunCloser,
    notify,
  });

  return (
    <div className="space-y-4">
      <OutreachHubLauncherBar
        dryRunMode={dryRunMode} hubMode={hubMode} setHubMode={setHubMode}
        handleSwitchToFollowup={handleSwitchToFollowup} effectiveBatchId={effectiveBatchId}
        sentCount={activeBatchInfo?.sent ?? 0} totalCount={activeBatchInfo?.total ?? batchClinics.length}
        isOutreachRunning={isOutreachRunning} handleStopAutomation={handleStopAutomation}
        selectedBatchId={selectedBatchId} setSelectedBatchId={setSelectedBatchId}
        batchLoading={batchLoading} displayedBatchOptions={displayedBatchOptions}
        onReload={() => { if (selectedBatchId) { fetchBatchClinics(selectedBatchId); } else { fetchBatchMeta(); } }}
        rebalancing={rebalancing} handleRebalance={handleRebalance}
      />

      {/* 2. Unified Kestrel-Style 2-Pane Outreach Automation Console */}
      <OutreachConsole
        activeBatchId={effectiveBatchId ?? "BATCH-01"}
        channelTab={channelTab}
        onChannelTabChange={setChannelTab}
        allowedChannels={activeHustle?.allowed_channels}
        dryRunMode={dryRunMode}
        isOutreachRunning={isOutreachRunning}
        activeOutreachChannel={activeOutreachChannel}
        handleSimulateSend={handleSimulateSend}
        handleStopAutomation={handleStopAutomation}
        waSent={waSent}
        waLimit={waLimit}
        waPct={waPct}
        waTargetLabel={waTargetLabel}
        emailSent={emailSent}
        emailLimit={emailLimit}
        emailPct={emailPct}
        emailTargetLabel={emailTargetLabel}
        igSent={igSent}
        igLimit={igLimit}
        igPct={igPct}
        igTargetLabel={igTargetLabel}
      />

      {/* 3. Main Workspace: Left-Side Clinic Message Card + Right-Side Compact Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <OutreachHubWorkspace
          selectedClinic={selectedClinic}
          hubMode={hubMode}
          hasDisplayedBatches={displayedBatchOptions.length > 0}
          filteredClinicsCount={filteredClinics.length}
          batchLoading={batchLoading}
          editPhone={editPhone}
          setEditPhone={setEditPhone}
          saveContact={saveContact}
          savingDeck={savingDeck}
          setSelectedLeadId={setSelectedLeadId}
          toggleSent={handleMarkSentAndAdvance}
          togglingSent={togglingSent}
          handleCopyVideo={handleCopyVideo}
          editWaMsg1={editWaMsg1}
          setEditWaMsg1={setEditWaMsg1}
          editWaMsg2={editWaMsg2}
          setEditWaMsg2={setEditWaMsg2}
          copyText={copyText}
          handleCopyMessage2={handleCopyMessage2}
          saveMessages={saveMessages}
          resetMessages={() => {
            if (!selectedClinic) return;
            const c = selectedClinic as typeof selectedClinic & { wa_message_1?: string; wa_message_2?: string };
            setEditWaMsg1(c.wa_message_1 || "");
            setEditWaMsg2(c.wa_message_2 || "");
            notify("Reset messages to saved values");
          }}
          handleOpenWhatsApp={handleOpenWhatsApp}
          handleMarkSentAndAdvance={handleMarkSentAndAdvance}
          handleRunCloser={handleRunCloser}
          dryRunMode={dryRunMode}
          effectiveBatchId={effectiveBatchId}
        />

        <OutreachHubQueuePanel
          queueTitle={queueTitle}
          filteredClinics={filteredClinics}
          totalBatchClinics={batchClinics.length}
          queueSearch={queueSearch}
          setQueueSearch={setQueueSearch}
          queueFilter={queueFilter}
          setQueueFilter={setQueueFilter}
          hubMode={hubMode}
          selectedClinicId={selectedClinicId}
          setSelectedClinicId={setSelectedClinicId}
        />
      </div>
    </div>
  );
}
