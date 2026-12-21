/* eslint-disable @typescript-eslint/no-explicit-any */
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


export function SidebarCollapsed(props: any) {
  const {
    isSettings, isCockpit, settingsTab, cockpitTab, setCockpitTab,
    setPipelineBoardExpanded, handleBackToWorkspace, collapsedItems,
    collapsedDropdownRef, toggleGlobalAutomation, globalAutomationEnabled,
    profileMenuOpen, setProfileMenuOpen, operatorProfile, renderProfilePopover,
  } = props;
  const { activeTab, setActiveTab, setSidebarCollapsed, setSettingsTab } = useCRM();
    return (
      <div className="flex flex-col justify-between items-center w-full h-full">
        <div className="flex flex-col items-center w-full">
          {/* Top: Logo + Expand Toggle */}
          <div className="flex flex-col items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center font-bold text-xs shadow-xs">
              H
            </div>

            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Compact Divider */}
          <div className="w-8 my-3 border-t border-slate-100 dark:border-[#27272A]" />

          {/* If Settings is active, show crisp Back to Workspace button */}
          {isSettings && (
            <button
              type="button"
              onClick={handleBackToWorkspace}
              className="w-10 h-10 mb-2 rounded-xl flex items-center justify-center bg-slate-100 hover:bg-zinc-900 hover:text-white dark:bg-zinc-800 dark:hover:bg-zinc-100 dark:hover:text-zinc-900 text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
              title="Back to Workspace"
              aria-label="Back to Workspace"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          {/* Navigation Icons Grouped Right Below Divider (No middle gap!) */}
          <nav className="flex flex-col items-center gap-2">
            {collapsedItems.map((item: any) => {
              const Icon = item.icon;
              const active = isSettings
                ? settingsTab === item.id
                : isCockpit
                ? cockpitTab === item.id
                : activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (isSettings) {
                      setSettingsTab(item.id);
                    } else if (isCockpit) {
                      setCockpitTab(item.id as any);
                    } else {
                      setActiveTab(item.id as CRMTab);
                      if (item.id === "board") setPipelineBoardExpanded(true);
                    }
                  }}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer relative group ${
                    active
                      ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900 scale-105"
                      : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                  title={item.label}
                  aria-label={item.label}
                >
                  <Icon className="w-4 h-4" />
                  {active && (
                    <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-1 h-4 rounded-full bg-zinc-900 dark:bg-white" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Footer Block: Pushed to bottom via mt-auto */}
        <div
          ref={collapsedDropdownRef}
          className="mt-auto flex flex-col items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#27272A] w-full relative"
        >
          {/* Autopilot Indicator Button with crisp emerald dot */}
          <button
            type="button"
            onClick={toggleGlobalAutomation}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all cursor-pointer relative ${
              globalAutomationEnabled
                ? "bg-zinc-900 text-white border-zinc-700 dark:bg-white dark:text-zinc-900"
                : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800"
            }`}
            title={
              globalAutomationEnabled
                ? "Autopilot Active (Click to pause)"
                : "Autopilot Paused (Click to activate)"
            }
            aria-label="Toggle Autopilot"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                globalAutomationEnabled
                  ? "bg-emerald-500 ring-4 ring-emerald-500/15"
                  : "bg-amber-500 ring-4 ring-amber-500/15"
              }`}
            />
          </button>

          {/* User Profile Avatar (Click to open compact Popover) */}
          <button
            type="button"
            onClick={() => setProfileMenuOpen((prev: boolean) => !prev)}
            className="w-9 h-9 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center font-bold text-xs shadow-xs hover:ring-2 hover:ring-zinc-400 transition-all cursor-pointer"
            title="Captain Profile & Settings"
            aria-label="User Profile"
            aria-expanded={profileMenuOpen}
          >
            {operatorProfile?.initials || "AT"}
          </button>

          {/* Compact Popover anchored to the right side of the collapsed dock */}
          {profileMenuOpen &&
            renderProfilePopover(
              "absolute left-full bottom-0 ml-3 w-64 animate-in fade-in slide-in-from-left-2 duration-150"
            )}
        </div>
      </div>
    );
}
