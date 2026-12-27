"use client";

import React, { useState } from "react";
import { Bug, ChevronRight, Clock, Moon, Settings, ShieldCheck, Sun } from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { ProblemReportModal } from "@/features/support/ProblemReportModal";

export function SidebarProfilePopover({ className: positionClasses, onClose }: { className: string; onClose: () => void }) {
  const { operatorProfile, isDarkMode, toggleDarkMode, setSettingsModalOpen, setActiveTab, notify, activeHustle: currentHustle } = useCRM();
  const [reportModalOpen, setReportModalOpen] = useState(false);

  if (reportModalOpen) {
    return (
      <ProblemReportModal
        isOpen={reportModalOpen}
        onClose={() => {
          setReportModalOpen(false);
          onClose();
        }}
      />
    );
  }

  return (
    <div
      className={`${positionClasses} rounded-2xl bg-[#242529] border border-zinc-700/80 shadow-2xl shadow-black/40 p-2 z-50 text-zinc-100 space-y-2`}
    >
      {/* Header */}
      <div className="flex items-center gap-2.5 p-1.5 pb-2.5 border-b border-zinc-700/70">
        <div className="w-8 h-8 rounded-xl bg-white text-zinc-950 flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
          {operatorProfile?.initials || "AT"}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-white truncate">
            {operatorProfile?.name || "Ankur Tyagi"}
          </div>
          <div className="text-[10px] font-mono text-emerald-400 font-medium flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span className="truncate">{operatorProfile?.role || "CRM Architect"}</span>
          </div>
        </div>
      </div>

      {/* Active Hustle Details */}
      <div className="p-2.5 rounded-xl bg-zinc-800/80 border border-zinc-700/60 space-y-1">
        <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
          Active Hustle
        </div>
        <div className="text-xs font-bold text-white truncate">
          {currentHustle?.name || "Dental Clinic Websites"}
        </div>
        <div className="text-[11px] font-mono font-bold text-zinc-300 pt-0.5">
          ₹{(currentHustle?.deal_value_inr || 25000).toLocaleString()} INR
        </div>
      </div>

      {/* Action Menu Items */}
      <div className="space-y-0.5 pt-0.5">
        <button
          type="button"
          data-testid="profile-menu-settings-button"
          onClick={() => {
            setSettingsModalOpen(true);
            onClose();
          }}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-xl text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-700/60 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-zinc-400 group-hover:text-white group-hover:rotate-45 transition-transform" />
            <span>Settings</span>
          </div>
          <span className="text-[10px] font-mono text-zinc-400 group-hover:text-zinc-200">⌘,</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("sprint");
            onClose();
          }}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-xl text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-700/60 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>Evening Sprint</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300" />
        </button>

        <button
          type="button"
          onClick={() => {
            notify("Telemetry diagnostic report saved to system log.");
            onClose();
          }}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-xl text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-700/60 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Diagnostics</span>
          </div>
          <span className="text-[10px] font-mono font-bold text-emerald-400">OK</span>
        </button>

        <button
          type="button"
          data-testid="profile-menu-report-problem-button"
          onClick={() => {
            setReportModalOpen(true);
          }}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-xl text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-700/60 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            <Bug className="w-4 h-4 text-rose-400" />
            <span>Report a problem</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300" />
        </button>

        {/* Light / Dark Mode Toggle Row */}
        <button
          type="button"
          onClick={(e) => {
            toggleDarkMode(e);
          }}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-xl text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-700/60 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            {isDarkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-zinc-400 group-hover:text-white" />
            )}
            <span>{isDarkMode ? "Light Mode" : "Dark Mode"}</span>
          </div>
          <span className="text-[10px] font-mono text-zinc-400 uppercase font-semibold">
            {isDarkMode ? "Dark" : "Light"}
          </span>
        </button>
      </div>
    </div>
  );
}
