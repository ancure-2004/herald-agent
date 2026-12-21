"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import {
  Calendar,
  CheckCircle2,
  PhoneCall,
  Play,
  RefreshCw,
  Square,
} from "lucide-react";

const QUICK_NOTE_CHIPS = [
  "+ Liked Mobile Booking",
  "+ Hesitant on Rs. 15k",
  "+ Needs Partner Approval",
  "+ Send Practo Comparison PDF",
  "+ Call Back Thursday 5pm",
];

interface CallLogFormProps {
  outcome: string;
  setOutcome: (val: string) => void;
  durationSeconds: number;
  setDurationSeconds: (val: number) => void;
  isTimerRunning: boolean;
  toggleStopwatch: () => void;
  rawText: string;
  setRawText: (val: string) => void;
  handleInsertQuickNote: (phrase: string) => void;
  followUpDate: string;
  setFollowUpDate: (val: string) => void;
  setFollowUpNote: (val: string) => void;
  handleQuickFollowUp: (daysAhead: number, hour?: number) => void;
  isSubmitting: boolean;
  handleLogCall: (e: React.FormEvent) => void;
}

export function CallLogForm({
  outcome,
  setOutcome,
  durationSeconds,
  setDurationSeconds,
  isTimerRunning,
  toggleStopwatch,
  rawText,
  setRawText,
  handleInsertQuickNote,
  followUpDate,
  setFollowUpDate,
  setFollowUpNote,
  handleQuickFollowUp,
  isSubmitting,
  handleLogCall,
}: CallLogFormProps) {
  return (
    <div className="bg-white dark:bg-[#18181B] rounded-2xl border border-slate-200/80 dark:border-[#27272A] p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#27272A] text-zinc-700 dark:text-zinc-300 flex items-center justify-center">
            <PhoneCall className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Log Raw Call Transcript
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              AI will automatically extract Summary, Interests, Objections, Commitments, and Next Steps in &lt;10s.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleLogCall} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              Call Outcome
            </label>
            <Select
              value={outcome}
              onChange={(val) => setOutcome(val)}
              options={[
                { value: "connected", label: "Connected / Spoke to Doctor" },
                { value: "booked", label: "Meeting / Demo Booked" },
                { value: "gatekeeper", label: "Receptionist / Gatekeeper" },
                { value: "voicemail", label: "Voicemail / No Answer" },
                { value: "not_interested", label: "Not Interested" },
              ]}
              className="w-full"
              triggerClassName="!py-2 !px-3 font-semibold text-slate-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              Duration (seconds)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-20 px-2.5 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-[#27272A] border border-slate-200 dark:border-[#3F3F46] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />

              <div className="flex gap-1 shrink-0">
                {[60, 180, 300].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDurationSeconds(s)}
                    className="px-2 py-1.5 rounded-lg text-[10px] font-mono bg-slate-100 dark:bg-[#27272A] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-zinc-400 cursor-pointer"
                  >
                    {s / 60}m
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={toggleStopwatch}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ml-auto ${
                  isTimerRunning
                    ? "bg-rose-500 text-white animate-pulse shadow-sm"
                    : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                }`}
                title={isTimerRunning ? "Stop live timer" : "Start live call stopwatch"}
              >
                {isTimerRunning ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop ({Math.floor(durationSeconds / 60)}m {durationSeconds % 60}s)</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>Live Timer</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
            <span className="font-semibold">1-Click Quick Note Inserts</span>
            <span className="text-[10px]">Appends directly to transcript</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_NOTE_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleInsertQuickNote(chip.replace(/^\+\s*/, ""))}
                className="bg-slate-50 hover:bg-zinc-900 hover:text-white dark:bg-[#27272A] dark:hover:bg-zinc-100 dark:hover:text-zinc-900 text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-[#3F3F46] rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        <div>
          <textarea
            id="raw-transcript-input"
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Doctor was impressed with mobile booking speed.
Hesitant on Rs. 15,000 package.
Agreed to partner follow-up on Thursday 5pm.
Send Practo comparison PDF on WhatsApp."
            className="w-full p-3 rounded-2xl text-xs font-mono bg-slate-50 dark:bg-[#27272A] border border-slate-200 dark:border-[#3F3F46] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 resize-y min-h-[72px] leading-relaxed"
          />
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#27272A]/60 border border-slate-200/70 dark:border-[#3F3F46]/70 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-300">
              <Calendar className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" />
              <span>Schedule Next Follow-up (Optional)</span>
            </div>
            {followUpDate && (
              <button
                type="button"
                onClick={() => {
                  setFollowUpDate("");
                  setFollowUpNote("");
                }}
                className="text-[10px] text-rose-500 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => handleQuickFollowUp(1, 11)}
                className="px-2 py-1 rounded-lg text-[10px] font-medium bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#3F3F46] text-slate-600 dark:text-zinc-300 hover:border-slate-400 cursor-pointer"
              >
                Tomorrow 11am
              </button>
              <button
                type="button"
                onClick={() => handleQuickFollowUp(2, 17)}
                className="px-2 py-1 rounded-lg text-[10px] font-medium bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#3F3F46] text-slate-600 dark:text-zinc-300 hover:border-slate-400 cursor-pointer"
              >
                In 2 Days 5pm
              </button>
              <button
                type="button"
                onClick={() => handleQuickFollowUp(4, 17)}
                className="px-2 py-1 rounded-lg text-[10px] font-medium bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#3F3F46] text-slate-600 dark:text-zinc-300 hover:border-slate-400 cursor-pointer"
              >
                Thursday 5pm
              </button>
            </div>

            <input
              type="datetime-local"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="px-2.5 py-1 rounded-lg text-xs font-mono bg-white dark:bg-[#18181B] border border-slate-200 dark:border-[#3F3F46] text-slate-800 dark:text-zinc-200 focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-[#27272A]">
          <span className="text-[11px] text-slate-400">
            Parses structured notes &amp; updates timeline
          </span>

          <button
            type="submit"
            disabled={isSubmitting || !rawText.trim()}
            className="bg-zinc-900 hover:bg-zinc-800 disabled:bg-slate-200 disabled:text-slate-400 dark:bg-zinc-100 dark:hover:bg-white dark:disabled:bg-slate-800 dark:disabled:text-slate-500 text-white dark:text-zinc-900 font-medium text-xs px-4 py-2.5 rounded-xl shadow-sm transition-all flex items-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Structuring Call Notes...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Save &amp; Parse Call Log</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
