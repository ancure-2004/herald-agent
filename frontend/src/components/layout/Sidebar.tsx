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

import { SidebarProfilePopover } from "./SidebarProfilePopover";
import { SidebarCollapsed } from "./SidebarCollapsed";
import { SidebarFooter } from "./SidebarFooter";
export function Sidebar() {
  const {
    sidebarCollapsed,
    setSidebarCollapsed,
    activeTab,
    setActiveTab,
    surface,
    setSurface,
    cockpitTab,
    setCockpitTab,
    pipelineBoardExpanded,
    setPipelineBoardExpanded,
    activeSmartView,
    setActiveSmartView,
    globalAutomationEnabled,
    toggleGlobalAutomation,
    hustles,
    activeHustleId,
    notify,
    isDarkMode,
    toggleDarkMode,
    settingsTab,
    setSettingsTab,
    setSettingsModalOpen,
    handleBackToWorkspace,
    operatorProfile,
  } = useCRM();

  const [profileMenuOpen, setProfileMenuOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const collapsedDropdownRef = useRef<HTMLDivElement | null>(null);

  const isSettings = activeTab === "settings";
  const isCockpit = surface === "cockpit" || activeTab === "autopilot";
  const currentHustle = hustles.find((h) => h.id === activeHustleId);

  // Close profile dropdown on click outside or Esc key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideOpen = dropdownRef.current?.contains(target);
      const insideCollapsed = collapsedDropdownRef.current?.contains(target);
      if (!insideOpen && !insideCollapsed) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProfileMenuOpen(false);
      }
    };
    if (profileMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileMenuOpen]);

  // Strict Surface Separation: Exactly one home per feature
  const managementNav = [
    { id: "dashboard", label: "Overview", icon: Home },
    { id: "inbox", label: "Inbox / WhatsApp", icon: MessageSquare },
    { id: "board", label: "Kanban Board", icon: LayoutGrid },
    { id: "table", label: "Leads Table", icon: TableIcon },
    { id: "calls", label: "Call Briefs", icon: PhoneCall },
  ];

  const cockpitNav = [
    { id: "attention", label: "Attention & Velocity", icon: Gauge },
    { id: "discovery", label: "Discovery Engine", icon: Compass },
    { id: "factory", label: "Demo Factory", icon: Layers },
    { id: "outreach", label: "Outreach Automation", icon: Send },
  ];

  const settingsNav = [
    { id: "blueprint", label: "Hustle & Blueprint", icon: Sparkles },
    { id: "waterfall", label: "Discovery Waterfall", icon: Layers },
    { id: "quotas", label: "Quotas & Safety Caps", icon: Sliders },
    { id: "mcp", label: "MCP & Integrations", icon: Cpu },
    { id: "appearance", label: "Appearance & UI", icon: Palette },
    { id: "profile", label: "Operator Profile", icon: User },
  ];

  // Shared Compact Popover Content (premium dark grayish styling)
  const renderProfilePopover = (cls: string) => (
    <SidebarProfilePopover className={cls} onClose={() => setProfileMenuOpen(false)} />
  );

  // -------------------------------------------------------------
  // COLLAPSED SIDEBAR CONTENT RENDERER
  // -------------------------------------------------------------
  const renderCollapsedContent = () => {
    const collapsedItems = isSettings ? settingsNav : isCockpit ? cockpitNav : managementNav;

    return (
      <SidebarCollapsed
        isSettings={isSettings}
        isCockpit={isCockpit}
        settingsTab={settingsTab}
        cockpitTab={cockpitTab}
        setCockpitTab={setCockpitTab}
        setPipelineBoardExpanded={setPipelineBoardExpanded}
        handleBackToWorkspace={handleBackToWorkspace}
        collapsedItems={collapsedItems}
        collapsedDropdownRef={collapsedDropdownRef}
        toggleGlobalAutomation={toggleGlobalAutomation}
        globalAutomationEnabled={globalAutomationEnabled}
        profileMenuOpen={profileMenuOpen}
        setProfileMenuOpen={setProfileMenuOpen}
        operatorProfile={operatorProfile}
        renderProfilePopover={renderProfilePopover}
      />
    );
  };

  // -------------------------------------------------------------
  // EXPANDED SIDEBAR CONTENT RENDERER
  // -------------------------------------------------------------
  const renderExpandedContent = () => (
    <div className="flex flex-col justify-between w-full h-full min-w-0">
      {/* Top Header: Brand Logo + Workspace Name + Collapse Toggle */}
      <div className="flex items-center justify-between pb-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center font-bold text-xs shadow-xs">
            H
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white leading-tight">
              Herald
            </div>
            <div className="text-[10px] text-slate-400 font-medium leading-tight">
              {isSettings ? "Workspace Settings" : "Operations Workspace"}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSidebarCollapsed(true)}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
          title="Collapse Sidebar"
          aria-label="Collapse Sidebar"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Compact Divider */}
      <div className="my-3 border-t border-slate-100 dark:border-[#27272A]" />

      {/* Navigation Menu Grouped at Top */}
      <div className="overflow-y-auto no-scrollbar pr-0.5">
        {isSettings ? (
          <div>
            {/* Top Action Button: Back to Workspace */}
            <button
              type="button"
              onClick={handleBackToWorkspace}
              className="w-full bg-slate-100 hover:bg-zinc-900 hover:text-white dark:bg-zinc-800 dark:hover:bg-zinc-100 dark:hover:text-zinc-900 text-zinc-800 dark:text-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-2 transition-colors mb-4 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Workspace</span>
            </button>

            <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Settings &amp; Preferences
            </div>

            <nav className="space-y-1">
              {settingsNav.map((item) => {
                const Icon = item.icon;
                const active = settingsTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSettingsTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 rounded-xl font-medium shadow-xs"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        ) : (
          <div>
            <div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              {isCockpit ? "Cockpit Flight Deck" : "CRM Management"}
            </div>

            <nav className="space-y-1">
              {isCockpit ? (
                /* COCKPIT NAVIGATION: 4 COCKPIT TABS */
                <div className="space-y-1">
                  {cockpitNav.map((item) => {
                    const Icon = item.icon;
                    const active = cockpitTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCockpitTab(item.id as any)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                /* MANAGEMENT NAVIGATION: DASHBOARD, INBOX, CALLS, BOARD, TABLE */
                managementNav.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;

                  if (item.id === "board") {
                    return (
                      <div key="board" className="space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("board");
                            setPipelineBoardExpanded((prev) =>
                              activeTab === "board" ? !prev : true
                            );
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                              : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Icon className="w-4 h-4" />
                            <span>{item.label}</span>
                          </div>
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setPipelineBoardExpanded(!pipelineBoardExpanded);
                            }}
                            className="p-1 rounded-md hover:bg-white/20 transition-colors"
                          >
                            {pipelineBoardExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                            )}
                          </div>
                        </button>

                        {/* Sub-menu of Smart Queues */}
                        {pipelineBoardExpanded && (
                          <div className="ml-4 pl-2.5 border-l-2 border-slate-200 dark:border-[#27272A] space-y-0.5 py-1 animate-in fade-in slide-in-from-top-1 duration-150">
                            {[
                              { slug: "all_active", label: "All Active Pipeline", icon: LayoutGrid },
                              { slug: "review_tray", label: "Review Tray (Ready)", icon: CheckCircle2 },
                              { slug: "due_today", label: "Due Today & Overdue", icon: Clock },
                              { slug: "hot_intent", label: "Hot Demo Viewers", icon: Flame },
                              { slug: "replied_warm", label: "Active Replies", icon: MessageSquare },
                              { slug: "archived", label: "Archived & DNC", icon: Archive },
                            ].map((v) => {
                              const SubIcon = v.icon;
                              const isSubActive =
                                activeTab === "board" && activeSmartView === v.slug;
                              return (
                                <button
                                  key={v.slug}
                                  type="button"
                                  onClick={() => {
                                    setActiveSmartView(v.slug);
                                    setActiveTab("board");
                                  }}
                                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer relative group ${
                                    isSubActive
                                      ? "bg-slate-100 text-slate-900 font-medium dark:bg-white/[0.1] dark:text-white"
                                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                  }`}
                                >
                                  <div className="flex items-center gap-2 truncate">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        isSubActive
                                          ? "bg-zinc-900 dark:bg-white"
                                          : "bg-slate-300 dark:bg-slate-600"
                                      }`}
                                    />
                                    <SubIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    <span className="truncate">{v.label}</span>
                                  </div>
                                  {isSubActive && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-900 dark:bg-white shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id as CRMTab)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                          : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })
              )}
            </nav>
          </div>
        )}
      </div>

      <SidebarFooter renderProfilePopover={renderProfilePopover} />
    </div>
  );
  return (
    <aside
      className={`shrink-0 m-3 h-[calc(100dvh-1.5rem)] rounded-2xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-sm flex flex-col justify-start transition-all duration-200 z-20 relative ${
        sidebarCollapsed
          ? "w-18 p-2.5 items-center"
          : "w-18 md:w-64 p-2.5 md:p-3.5 items-center md:items-stretch"
      }`}
    >
      {sidebarCollapsed ? (
        renderCollapsedContent()
      ) : (
        <>
          <div className="w-full h-full flex flex-col md:hidden">
            {renderCollapsedContent()}
          </div>
          <div className="w-full h-full hidden md:flex flex-col min-w-0">
            {renderExpandedContent()}
          </div>
        </>
      )}
    </aside>
  );
}
