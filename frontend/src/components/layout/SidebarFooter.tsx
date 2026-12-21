"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Cpu,
  Flame,
  Gauge,
  Home,
  Layers,
  LayoutGrid,
  MessageSquare,
  Moon,
  Palette,
  PanelLeft,
  PanelLeftClose,
  PhoneCall,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Table as TableIcon,
  User,
} from "lucide-react";
import { useCRM, CRMTab } from "@/context/CRMContext";


export function SidebarFooter({ renderProfilePopover }: { renderProfilePopover: (cls: string) => React.ReactNode }) {
  const {
    globalAutomationEnabled, toggleGlobalAutomation,
    operatorProfile, setSettingsModalOpen, setSettingsTab, setActiveTab,
    isDarkMode, toggleDarkMode,
  } = useCRM();
  const [profileMenuOpen, setProfileMenuOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <>
      {/* Bottom Footer Block: Pushed to bottom via mt-auto */}
      <div
        ref={dropdownRef}
        className="mt-auto pt-3 border-t border-slate-100 dark:border-[#27272A] space-y-2.5 shrink-0"
      >
        {/* Compact Autopilot Status Card with crisp emerald dot */}
        <div className="bg-zinc-900 text-white dark:bg-zinc-800 rounded-xl p-2.5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                globalAutomationEnabled
                  ? "bg-emerald-500 ring-4 ring-emerald-500/15"
                  : "bg-amber-500 ring-4 ring-amber-500/15"
              }`}
            />
            <div className="truncate">
              <div className="text-[11px] font-bold leading-tight truncate">
                {globalAutomationEnabled ? "Autopilot Active" : "Autopilot Paused"}
              </div>
              <div className="text-[9px] text-zinc-400 leading-tight">
                {globalAutomationEnabled ? "Outreach & guards live" : "Manual review mode"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleGlobalAutomation}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors shrink-0 ${
              globalAutomationEnabled
                ? "bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                : "bg-emerald-600 hover:bg-emerald-500 text-white"
            }`}
          >
            {globalAutomationEnabled ? "Pause" : "Enable"}
          </button>
        </div>

        {/* User Profile Footer Row with relative popover wrapper */}
        <div className="pt-2 border-t border-slate-100 dark:border-[#27272A]/80 relative">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer group text-left flex-1 py-1 px-1 rounded-xl hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
              title="Captain Profile & Settings"
              aria-expanded={profileMenuOpen}
            >
              <div className="w-8 h-8 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center font-bold text-xs shadow-xs group-hover:ring-2 group-hover:ring-zinc-400 transition-all shrink-0">
                {operatorProfile?.initials || "AT"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {operatorProfile?.name || "Ankur Tyagi"}
                </div>
                <div className="text-[10px] text-slate-400 font-medium truncate">
                  {operatorProfile?.role || "CRM Architect"}
                </div>
              </div>
            </button>

            {/* Chevron Arrow Button opening popover anchored cleanly above account button */}
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Toggle Profile Menu"
              aria-label="Toggle Profile Menu"
            >
              <ChevronUp
                className={`w-4 h-4 transition-transform duration-200 ${
                  profileMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {/* Compact Profile Popover anchored right above account button aligned with sidebar edges */}
          {profileMenuOpen &&
            renderProfilePopover(
              "absolute left-0 right-0 bottom-full mb-2 animate-in fade-in slide-in-from-bottom-2 duration-150"
            )}
        </div>
      </div>

    </>
  );
}
