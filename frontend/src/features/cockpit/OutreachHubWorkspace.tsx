"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  Send,
  Copy,
  Save,
  Phone,
  Video,
  RotateCcw,
  Link2,
} from "lucide-react";
import { env } from "@/config/env";
import { BatchClinic } from "./outreachHubHelpers";

interface OutreachHubWorkspaceProps {
  selectedClinic: BatchClinic | null;
  hubMode: "outreach" | "followup";
  hasDisplayedBatches: boolean;
  filteredClinicsCount: number;
  batchLoading: boolean;
  editPhone: string;
  setEditPhone: (v: string) => void;
  saveContact: () => void;
  savingDeck: boolean;
  setSelectedLeadId: (id: number) => void;
  toggleSent: () => void;
  togglingSent: boolean;
  handleCopyVideo: () => void;
  editWaMsg1: string;
  setEditWaMsg1: (v: string) => void;
  editWaMsg2: string;
  setEditWaMsg2: (v: string) => void;
  copyText: (text: string, label: string) => void;
  handleCopyMessage2: () => void;
  saveMessages: () => void;
  resetMessages: () => void;
  handleOpenWhatsApp: () => void;
  handleMarkSentAndAdvance: () => void;
  handleRunCloser: (
    channel: "email" | "whatsapp" | "instagram",
    dryRun?: boolean,
    clinicId?: number,
    batchId?: string
  ) => void | Promise<void>;
  dryRunMode: boolean;
  effectiveBatchId?: string;
}

export const OutreachHubWorkspace: React.FC<OutreachHubWorkspaceProps> = ({
  selectedClinic,
  hubMode,
  hasDisplayedBatches,
  filteredClinicsCount,
  batchLoading,
  editPhone,
  setEditPhone,
  saveContact,
  savingDeck,
  setSelectedLeadId,
  toggleSent,
  togglingSent,
  handleCopyVideo,
  editWaMsg1,
  setEditWaMsg1,
  editWaMsg2,
  setEditWaMsg2,
  copyText,
  handleCopyMessage2,
  saveMessages,
  resetMessages,
  handleOpenWhatsApp,
  handleMarkSentAndAdvance,
  handleRunCloser,
  dryRunMode,
  effectiveBatchId,
}) => (
  <div className="lg:col-span-9 p-5 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] shadow-xs space-y-4">
    {!selectedClinic ? (
      hubMode === "followup" && (!hasDisplayedBatches || filteredClinicsCount === 0) ? (
        <div className="py-16 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center shadow-xs">
            <Clock className="w-6 h-6 text-slate-400 dark:text-zinc-500" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-zinc-900 dark:text-white">
              No follow-ups pending or upcoming
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm">
              All sent pitches are current or awaiting responses. When leads view demos or schedule follow-ups, they will appear here.
            </p>
          </div>
        </div>
      ) : (
        <div className="text-xs text-slate-400 text-center py-16">
          {batchLoading ? "Loading batch..." : "Select a clinic from the queue to view its outreach workspace."}
        </div>
      )
    ) : (
      <>
        <div className="space-y-3 pb-4 mb-1 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-base font-bold text-zinc-900 dark:text-white truncate">
                {selectedClinic.name}
              </span>
              <span className="bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-white/[0.08] rounded-md px-2 py-0.5 text-[11px] font-mono shrink-0">
                {selectedClinic.batch_id}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] rounded-xl px-2.5 py-1 flex items-center gap-1.5 shadow-2xs">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="WhatsApp phone"
                  className="w-28 sm:w-36 bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={saveContact}
                  disabled={savingDeck}
                  className="bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer disabled:opacity-50"
                >
                  Save
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLeadId(selectedClinic.id)}
                className="bg-white dark:bg-[#27272A] hover:bg-slate-50 dark:hover:bg-slate-700/60 border border-slate-200/80 dark:border-white/[0.1] text-zinc-800 dark:text-zinc-200 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer transition-all flex items-center gap-1.5 shadow-2xs"
              >
                <Link2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Lead Card</span>
              </button>

              <button
                type="button"
                onClick={toggleSent}
                disabled={togglingSent}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50 ${
                  selectedClinic.is_sent
                    ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30"
                    : "bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 text-slate-700 dark:text-zinc-300 border-slate-200/80 dark:border-white/[0.1]"
                }`}
              >
                {selectedClinic.is_sent ? "Sent ✓ · Undo" : "Mark as Sent"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-500 dark:text-zinc-400">
            <div className="truncate min-w-0">
              {selectedClinic.doctor}
              {selectedClinic.locality ? ` · ${selectedClinic.locality}` : ""}
              {selectedClinic.city ? `, ${selectedClinic.city}` : ""}
            </div>

            <div className="bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] p-0.5 rounded-xl inline-flex items-center gap-0.5">
              {(
                [
                  { label: "Switcher", url: selectedClinic.demo_url },
                  { label: "Modern", url: selectedClinic.template_urls?.modern },
                  { label: "Premium", url: selectedClinic.template_urls?.premium },
                  { label: "Warm", url: selectedClinic.template_urls?.warm },
                ] as { label: string; url?: string }[]
              )
                .filter((d) => !!d.url)
                .map((d) => (
                  <a
                    key={d.label}
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:bg-white dark:hover:bg-slate-800 hover:shadow-2xs text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                    <span>{d.label}</span>
                  </a>
                ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-5 items-start pt-1">
          <div className="w-full md:w-[280px] lg:w-[300px] shrink-0 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span className="font-semibold flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200">
                <Video className="w-3.5 h-3.5 text-zinc-500" />
                Walkthrough Video
              </span>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                  selectedClinic.has_video
                    ? "bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                    : "bg-slate-100 dark:bg-white/[0.06] text-slate-400"
                }`}
              >
                {selectedClinic.has_video ? "MP4 Ready" : "No Video"}
              </span>
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 shadow-inner aspect-[9/16] flex items-center justify-center">
              {selectedClinic.has_video ? (
                <video
                  key={selectedClinic.id}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain"
                  src={`${env.NEXT_PUBLIC_API_BASE_URL}/api/leads/${selectedClinic.id}/recording`}
                />
              ) : (
                <div className="p-4 text-center space-y-2">
                  <Video className="w-8 h-8 text-zinc-600 mx-auto" />
                  <div className="text-xs text-zinc-400 font-medium">No Walkthrough Video</div>
                  <div className="text-[10px] text-zinc-600 font-mono">Clinic-{selectedClinic.slug}.mp4</div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopyVideo}
              disabled={!selectedClinic.has_video}
              className="w-full bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white border border-slate-200/90 dark:border-zinc-700 rounded-xl py-2 px-3 text-xs font-semibold shadow-2xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              title="Press '2' to copy video to clipboard"
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span>Copy Video File</span>
              <span className="bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700 rounded px-1.5 py-0.5 font-mono text-[10px]">
                2
              </span>
            </button>
          </div>

          <div className="w-full flex-1 min-w-0 space-y-3.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">Message 1: Text Hook</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px]">{editWaMsg1.length} chars</span>
                  <button
                    type="button"
                    onClick={() => copyText(editWaMsg1, "Message 1")}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer flex items-center gap-1 transition-all"
                  >
                    <Copy className="w-3 h-3 text-slate-400" /> Copy
                  </button>
                </div>
              </div>
              <textarea
                value={editWaMsg1}
                onChange={(e) => setEditWaMsg1(e.target.value)}
                rows={6}
                placeholder="WhatsApp Message 1 (Text hook)..."
                className="w-full bg-slate-50/60 dark:bg-white/[0.03] focus:bg-white dark:focus:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl p-3 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed transition-all resize-y font-normal"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Message 2: Video Caption &amp; 3 Design Links
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px]">{editWaMsg2.length} chars</span>
                  <button
                    type="button"
                    onClick={handleCopyMessage2}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer flex items-center gap-1 transition-all"
                    title="Press '3' to copy Message 2"
                  >
                    <Copy className="w-3 h-3 text-slate-400" /> Copy (3)
                  </button>
                </div>
              </div>
              <textarea
                value={editWaMsg2}
                onChange={(e) => setEditWaMsg2(e.target.value)}
                rows={12}
                placeholder="WhatsApp Message 2 (Video caption & links)..."
                className="w-full bg-slate-50/60 dark:bg-white/[0.03] focus:bg-white dark:focus:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl p-3 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed transition-all resize-y font-normal"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={saveMessages}
                    disabled={savingDeck}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Messages</span>
                  </button>

                  {selectedClinic.has_custom_edits && (
                    <button
                      type="button"
                      onClick={resetMessages}
                      disabled={savingDeck}
                      className="flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-zinc-800 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset to Default</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 sm:max-w-md">
                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white border border-slate-200/90 dark:border-zinc-700 text-xs font-semibold shadow-xs transition-all cursor-pointer"
                    title={hubMode === "followup" ? "Press '1' to open WhatsApp with Follow-Up message" : "Press '1' to open WhatsApp with Message 1"}
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-500" />
                    <span>{hubMode === "followup" ? "Open Follow-Up" : "Open WhatsApp"}</span>
                    <span className="bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700 rounded px-1.5 py-0.5 font-mono text-[10px]">
                      1
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleMarkSentAndAdvance}
                    disabled={togglingSent}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    title="Press '4' or Spacebar to mark as Sent and advance"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
                    <span>{hubMode === "followup" ? "Follow-Up Sent & Next" : "Mark Sent & Next"}</span>
                    <span className="bg-zinc-800 text-zinc-300 dark:bg-zinc-200 dark:text-zinc-700 border border-zinc-700 dark:border-zinc-300 rounded px-1.5 py-0.5 font-mono text-[10px]">
                      Space
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleRunCloser("whatsapp", dryRunMode, selectedClinic.id, effectiveBatchId)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-zinc-900 hover:text-white dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 border border-slate-200/90 dark:border-zinc-700 text-xs font-semibold transition-all cursor-pointer group"
              >
                <Send className="w-3.5 h-3.5 text-slate-500 group-hover:text-white transition-colors" />
                <span>{hubMode === "followup" ? "1-Click Send Follow-Up to This Clinic" : "Send to This Clinic Only"}</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 group-hover:bg-amber-400/30 group-hover:text-amber-200 transition-colors">
                  {dryRunMode ? "DRY-RUN" : "LIVE"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </>
    )}
  </div>
);
