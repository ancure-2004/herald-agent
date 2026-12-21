"use client";

import React from "react";
import { Select } from "@/components/ui/Select";
import {
  Check,
  ChevronDown,
  ExternalLink,
  PanelRightOpen,
  Search,
} from "lucide-react";
import { Lead, Stage } from "@/types";

interface CallContextBarProps {
  activeLead: Lead | null;
  activeCallLeadId: number | null;
  stages?: Stage[];
  filteredLeads: Lead[];
  comboOpen: boolean;
  setComboOpen: React.Dispatch<React.SetStateAction<boolean>>;
  comboSearch: string;
  setComboSearch: (val: string) => void;
  comboRef: React.RefObject<HTMLDivElement | null>;
  comboInputRef: React.RefObject<HTMLInputElement | null>;
  handleSelectClinic: (leadId: number) => void;
  handleStageChange: (lead: Lead, stageId: number) => void;
  demoEngagement: string | null;
  mostInteractedTheme: string | null;
  setSelectedLeadId: (id: number) => void;
  formatDoctorName: (name?: string | null) => string;
}

export function CallContextBar({
  activeLead,
  activeCallLeadId,
  stages,
  filteredLeads,
  comboOpen,
  setComboOpen,
  comboSearch,
  setComboSearch,
  comboRef,
  comboInputRef,
  handleSelectClinic,
  handleStageChange,
  demoEngagement,
  mostInteractedTheme,
  setSelectedLeadId,
  formatDoctorName,
}: CallContextBarProps) {
  return (
    <div className="bg-white dark:bg-[#18181B] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] px-4 py-2.5 shadow-xs flex items-center justify-between gap-3 flex-wrap shrink-0">
      {/* Left: Clinic Selector + Inline Stage Selector */}
      <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
        <div ref={comboRef} className="w-72 md:w-84 min-w-[240px] relative">
          <button
            type="button"
            onClick={() => {
              setComboOpen((v) => !v);
              if (!comboOpen) {
                setTimeout(() => comboInputRef.current?.focus(), 50);
              }
            }}
            className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#18181B] border border-slate-200/80 dark:border-[#3F3F46]/80 shadow-xs hover:border-slate-300 dark:hover:border-slate-600 transition-all cursor-pointer text-left"
          >
            {activeLead ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#27272A] text-zinc-800 dark:text-zinc-200 border border-slate-200/80 dark:border-[#3F3F46] flex items-center justify-center font-semibold text-[11px] shrink-0">
                  {activeLead.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{activeLead.name}</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                    {formatDoctorName(activeLead.doctor_name)} · {activeLead.locality || "Delhi NCR"}
                  </div>
                </div>
              </div>
            ) : (
              <span className="text-xs text-slate-400">Select a clinic...</span>
            )}
            <div className="flex items-center gap-1 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${comboOpen ? "rotate-180" : ""}`} />
            </div>
          </button>

          {comboOpen && (
            <div className="absolute top-full left-0 right-0 mt-1.5 z-50 rounded-2xl shadow-2xl border border-slate-200 dark:border-[#3F3F46] bg-white dark:bg-[#18181B] overflow-hidden">
              <div className="p-2 border-b border-slate-100 dark:border-[#27272A]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    ref={comboInputRef}
                    type="text"
                    value={comboSearch}
                    onChange={(e) => setComboSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && filteredLeads.length > 0) {
                        handleSelectClinic(filteredLeads[0].id);
                      }
                      if (e.key === "Escape") {
                        setComboOpen(false);
                        setComboSearch("");
                      }
                    }}
                    placeholder="Search clinic, doctor, locality..."
                    className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-[#27272A] rounded-xl border border-slate-200 dark:border-[#3F3F46] text-slate-900 dark:text-zinc-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {filteredLeads.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-400">
                    No clinics match &quot;{comboSearch}&quot;
                  </div>
                ) : (
                  filteredLeads.map((l) => {
                    const isActive = l.id === activeCallLeadId;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => handleSelectClinic(l.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                          isActive
                            ? "bg-slate-100 dark:bg-[#27272A] font-semibold"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-[#27272A] border border-slate-200/80 dark:border-[#3F3F46] text-zinc-800 dark:text-zinc-200 flex items-center justify-center font-semibold text-[10px] shrink-0">
                          {l.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{l.name}</div>
                          <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                            {formatDoctorName(l.doctor_name)} · {l.locality || "Delhi NCR"}
                          </div>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 text-zinc-800 dark:text-zinc-200 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {activeLead && stages && (
          <div className="flex items-center gap-1.5 shrink-0">
            <Select
              value={String(activeLead.stage_id)}
              onChange={(val) => handleStageChange(activeLead, Number(val))}
              options={stages.map((st) => ({
                value: String(st.id),
                label: st.name,
              }))}
              title="Update Lead Stage directly"
              className="w-44"
              triggerClassName="!py-2 !px-3 font-semibold text-zinc-800 dark:text-zinc-200"
            />
          </div>
        )}
      </div>

      {/* Right: Telemetry Badge + Track Switcher + Lead Card Button */}
      <div className="flex flex-wrap items-center gap-2.5">
        {activeLead && demoEngagement && (
          <div className="bg-slate-100 dark:bg-[#27272A] text-zinc-800 dark:text-zinc-200 border border-slate-200/80 dark:border-[#3F3F46] font-medium px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-[11px] shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span>{demoEngagement}</span>
          </div>
        )}

        {activeLead && (
          <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-[#27272A]/80 p-0.5 rounded-xl border border-slate-200/80 dark:border-[#3F3F46]/80">
            {[
              { id: "modern", label: "Modern", path: `/modern/${activeLead.slug}` },
              { id: "premium", label: "Premium", path: `/premium/${activeLead.slug}` },
              { id: "warm", label: "Warm", path: `/warm/${activeLead.slug}` },
            ].map((theme) => {
              const isTop = mostInteractedTheme === theme.id;
              return (
                <a
                  key={theme.id}
                  href={`http://localhost:3001${theme.path}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`px-2.5 py-1 text-xs transition-all flex items-center gap-1 ${
                    isTop
                      ? "bg-white dark:bg-[#18181B] shadow-xs rounded-lg text-zinc-900 dark:text-white font-medium"
                      : "text-slate-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg font-normal"
                  }`}
                  title={`Open ${theme.label} demo (${theme.path})${isTop ? " - Top doctor interaction" : ""}`}
                >
                  <span>{theme.label}</span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                </a>
              );
            })}
          </div>
        )}

        {activeLead && (
          <button
            type="button"
            onClick={() => setSelectedLeadId(activeLead.id)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer shrink-0 bg-white dark:bg-[#18181B] border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-xs"
            title="Open universal Lead Card drawer"
          >
            <PanelRightOpen className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />
            <span>Lead Card</span>
          </button>
        )}
      </div>
    </div>
  );
}
