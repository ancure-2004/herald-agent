"use client";

import { useCallback, useEffect } from "react";
import { apiFetch } from "@/lib/api/client";
import { BatchClinic, postJson } from "./outreachHubHelpers";

interface UseOutreachHubActionsParams {
  selectedClinic: BatchClinic | null;
  filteredClinics: BatchClinic[];
  effectiveBatchId: string | undefined;
  editPhone: string;
  editWaMsg1: string;
  editWaMsg2: string;
  dryRunMode: boolean;
  setSavingDeck: (v: boolean) => void;
  setTogglingSent: (v: boolean) => void;
  setSelectedClinicId: (id: number | null) => void;
  fetchBatchClinics: (batchId: string) => Promise<void>;
  handleRunCloser: (
    channel: "whatsapp" | "email" | "instagram",
    dryRun: boolean,
    limit?: number,
    batchId?: string
  ) => void;
  notify: (msg: string, type?: "ok" | "err") => void;
}

export function useOutreachHubActions({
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
}: UseOutreachHubActionsParams) {
  const copyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        notify(`${label} copied`);
      } catch {
        notify("Copy failed", "err");
      }
    },
    [notify]
  );

  const saveContact = async () => {
    if (!selectedClinic) return;
    setSavingDeck(true);
    try {
      await postJson("/api/update-clinic-contact", {
        id: selectedClinic.id,
        primary_phone: editPhone,
        email: selectedClinic.email || "",
        ig_handle: selectedClinic.ig_handle || "",
        target_channel: selectedClinic.target_channel || "whatsapp",
      });
      notify("Phone updated successfully");
      await fetchBatchClinics(effectiveBatchId || selectedClinic.batch_id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save phone failed", "err");
    } finally {
      setSavingDeck(false);
    }
  };

  const saveMessages = async () => {
    if (!selectedClinic) return;
    setSavingDeck(true);
    try {
      await postJson("/api/update-clinic-messages", {
        id: selectedClinic.id,
        wa_message_1: editWaMsg1,
        wa_message_2: editWaMsg2,
        email_subject: selectedClinic.email_subject || "",
        email_body: selectedClinic.email_body || "",
        ig_message_1: (selectedClinic as BatchClinic & { ig_message_1?: string }).ig_message_1 || "",
      });
      notify("Messages updated successfully");
      await fetchBatchClinics(effectiveBatchId || selectedClinic.batch_id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save messages failed", "err");
    } finally {
      setSavingDeck(false);
    }
  };

  const handleOpenWhatsApp = useCallback(() => {
    if (!selectedClinic) return;
    const rawPhone = (editPhone || selectedClinic.primary_phone || "").replace(/[^\d+]/g, "");
    if (!rawPhone) {
      notify("No phone number available for WhatsApp", "err");
      return;
    }
    const cleanNum = rawPhone.startsWith("+") ? rawPhone.slice(1) : rawPhone;
    const text = encodeURIComponent(editWaMsg1 || "");
    window.open(`https://wa.me/${cleanNum}?text=${text}`, "_blank", "noopener,noreferrer");
    notify("Opened WhatsApp with Message 1 pre-filled");
  }, [selectedClinic, editPhone, editWaMsg1, notify]);

  const handleCopyVideo = useCallback(async () => {
    if (!selectedClinic) return;
    try {
      const res = await apiFetch<{
        ok: boolean;
        path?: string;
        filename?: string;
        file_url?: string;
        copied_system?: boolean;
        message?: string;
      }>(`/api/leads/${selectedClinic.id}/copy-video`, { method: "POST" });

      if (res?.path) {
        try {
          await navigator.clipboard.writeText(res.path);
        } catch {
          // Non-fatal
        }
        notify(`Video file copied (${res.filename || "MP4"}). Ready to paste!`);
      } else {
        notify("No walkthrough video found for this clinic", "err");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Copy video failed", "err");
    }
  }, [selectedClinic, notify]);

  const handleCopyMessage2 = useCallback(async () => {
    if (!selectedClinic) return;
    if (!editWaMsg2) {
      notify("Message 2 is empty", "err");
      return;
    }
    await copyText(editWaMsg2, "Message 2");
  }, [selectedClinic, editWaMsg2, copyText, notify]);

  const handleMarkSentAndAdvance = useCallback(async () => {
    if (!selectedClinic) return;
    setTogglingSent(true);
    try {
      const wasSent = selectedClinic.is_sent;
      if (wasSent) {
        await postJson("/api/unmark-sent", { id: selectedClinic.id, channel: selectedClinic.target_channel });
        notify("Marked as unsent");
      } else {
        await postJson("/api/mark-sent", { id: selectedClinic.id, channel: selectedClinic.target_channel });
        notify("Marked as sent ✓");

        const currentIndex = filteredClinics.findIndex((c) => c.id === selectedClinic.id);
        if (currentIndex !== -1 && currentIndex + 1 < filteredClinics.length) {
          setSelectedClinicId(filteredClinics[currentIndex + 1].id);
        }
      }
      await fetchBatchClinics(effectiveBatchId || selectedClinic.batch_id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "err");
    } finally {
      setTogglingSent(false);
    }
  }, [
    selectedClinic,
    filteredClinics,
    fetchBatchClinics,
    effectiveBatchId,
    setTogglingSent,
    setSelectedClinicId,
    notify,
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable) {
          return;
        }
      }
      if (!selectedClinic) return;
      if (e.key === "1") {
        e.preventDefault();
        handleOpenWhatsApp();
      } else if (e.key === "2") {
        e.preventDefault();
        handleCopyVideo();
      } else if (e.key === "3") {
        e.preventDefault();
        handleCopyMessage2();
      } else if (e.key === "4" || e.code === "Space") {
        e.preventDefault();
        handleMarkSentAndAdvance();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedClinic, handleOpenWhatsApp, handleCopyVideo, handleCopyMessage2, handleMarkSentAndAdvance]);

  const handleSimulateSend = (channel: "WA" | "EMAIL" | "FALLBACK") => {
    if (channel === "WA") {
      handleRunCloser("whatsapp", dryRunMode, undefined, effectiveBatchId);
      notify(`Dispatched WhatsApp ${dryRunMode ? "dry-run" : "live"} payload (${effectiveBatchId ?? "auto"})!`);
    } else if (channel === "EMAIL") {
      handleRunCloser("email", dryRunMode, undefined, effectiveBatchId);
      notify(`Sent cold email ${dryRunMode ? "preview" : "outbound"} (${effectiveBatchId ?? "auto"})!`);
    } else {
      handleRunCloser("instagram", dryRunMode, undefined, effectiveBatchId);
      notify("Executed Instagram DM fallback rule successfully!");
    }
  };

  return {
    copyText,
    saveContact,
    saveMessages,
    handleOpenWhatsApp,
    handleCopyVideo,
    handleCopyMessage2,
    handleMarkSentAndAdvance,
    handleSimulateSend,
  };
}
