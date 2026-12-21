"use client";

import React, { useState, useMemo, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Calendar,
  ChevronDown,
  Plus,
} from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { DashboardKpiRow } from "./DashboardKpiRow";
import { DashboardBottomRow } from "./DashboardBottomRow";

function isLeadLost(lead: any): boolean {
  if (!lead) return false;
  if (lead.is_lost) return true;
  const status = (lead.status || "").toUpperCase();
  if (status === "CLOSED_LOST" || status === "LOST") return true;
  const stageSlug = (lead.stage_slug ?? lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (
    stageSlug === "lost" ||
    stageSlug === "closed_lost" ||
    stageSlug === "archived" ||
    stageSlug === "dnc" ||
    stageSlug.includes("lost")
  ) {
    return true;
  }
  if (lead.stage_rel?.is_lost) return true;
  if (lead.stage_id === 8) return true;
  if (Boolean(lead.do_not_contact)) return true;
  if (Boolean(lead.is_archived)) return true;
  return false;
}

function isLeadWon(lead: any): boolean {
  if (!lead) return false;
  if (lead.is_won) return true;
  const status = (lead.status || "").toUpperCase();
  if (status === "WON" || status === "CLOSED_WON") return true;
  const stageSlug = (lead.stage_slug ?? lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (
    stageSlug === "won" ||
    stageSlug === "closed_won" ||
    stageSlug === "client" ||
    stageSlug.includes("won")
  ) {
    return true;
  }
  if (lead.stage_rel?.is_won) return true;
  if (lead.stage_id === 7) return true;
  return false;
}

const DashboardCharts = dynamic(
  () => import("./DashboardCharts").then((mod) => mod.DashboardCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-[472px] lg:min-h-[242px]">
        <div className="lg:col-span-8 p-3 sm:p-3.5 rounded-2xl bg-[#1C1D1F] border border-[#2A2B2E] animate-pulse h-[226px] sm:h-[242px]" />
        <div className="lg:col-span-4 p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] animate-pulse h-[226px] sm:h-[242px]" />
      </div>
    ),
  }
);

export function DashboardView() {
  const {
    leads,
    liveFeed,
    setNewLeadModalOpen,
    setActiveTab,
    operatorProfile,
  } = useCRM();

  // 1. Current Date & Time Calculations
  const now = useMemo(() => new Date(), []);
  const [greeting, setGreeting] = useState<string>("Good morning");
  useEffect(() => {
    const hour = new Date().getHours();
    const signoff = operatorProfile?.signoff || "Ankur";
    if (hour >= 5 && hour < 12) {
      setGreeting(`Good morning, ${signoff} 👋`);
    } else if (hour >= 12 && hour < 17) {
      setGreeting(`Good afternoon, ${signoff} 👋`);
    } else {
      setGreeting(`Good evening, ${signoff} 👋`);
    }
  }, [operatorProfile?.signoff]);
  const currentMonthName = useMemo(() => now.toLocaleString("en-US", { month: "short" }), [now]);
  const currentYear = useMemo(() => now.getFullYear(), [now]);
  const daysInMonth = useMemo(
    () => new Date(currentYear, now.getMonth() + 1, 0).getDate(),
    [currentYear, now]
  );
  const dateRange = useMemo(
    () => `${currentMonthName} 1 - ${currentMonthName} ${daysInMonth}, ${currentYear}`,
    [currentMonthName, daysInMonth, currentYear]
  );
  const pipelineMonth = useMemo(() => `${currentMonthName} ${currentYear}`, [currentMonthName, currentYear]);

  // Active leads (excluding CLOSED_LOST, LOST, DNC, Archived)
  const activeLeads = useMemo(() => leads.filter((l) => !isLeadLost(l)), [leads]);
  const totalLostCount = useMemo(() => leads.filter(isLeadLost).length, [leads]);

  // Current-month filter for active metrics
  const isCurrentMonth = useMemo(() => {
    return (l: any) => {
      const dStr = l.created_at || l.updated_at;
      if (!dStr) return true;
      const d = new Date(dStr);
      return d.getFullYear() === currentYear && d.getMonth() === now.getMonth();
    };
  }, [currentYear, now]);

  const currentMonthActiveLeads = useMemo(() => {
    const cm = activeLeads.filter(isCurrentMonth);
    return cm.length > 0 ? cm : activeLeads;
  }, [activeLeads, isCurrentMonth]);

  // 2. KPI Counts & Metas from real CRM leads (current-month active metrics, excluding CLOSED_LOST)
  const totalClinics = currentMonthActiveLeads.length;

  const walkthroughsReady = useMemo(() => {
    return currentMonthActiveLeads.filter(
      (l) => l.packages?.some((p) => Boolean(p.video_file_path)) || l.stage_id === 2 || l.stage_id === 3
    ).length;
  }, [currentMonthActiveLeads]);

  const inOutreach = useMemo(() => {
    return currentMonthActiveLeads.filter(
      (l) => l.messages?.some((m) => m.direction === "outbound") || (l.stage_id >= 4 && l.stage_id <= 6)
    ).length;
  }, [currentMonthActiveLeads]);

  const needsFollowUp = useMemo(() => {
    return currentMonthActiveLeads.filter((l) => {
      // 3.3: Surface only leads that saw the demo, replied, or are due for follow-up
      const sawDemo =
        l.stage_id === 5 ||
        l.stage_slug === "viewed_demo" ||
        l.events?.some((e) => e.event_type === "page_view" || e.event_type === "demo_view");
      const hasReplied =
        l.stage_id === 6 ||
        l.stage_slug === "replied" ||
        l.status === "REPLIED" ||
        l.messages?.some((m) => m.direction === "inbound");
      const isDue = Boolean(
        l.needs_followup ||
        (l.next_followup_at && new Date(l.next_followup_at) <= now) ||
        (l.next_action_due_at && new Date(l.next_action_due_at) <= now)
      );

      return Boolean(sawDemo || hasReplied || isDue);
    }).length;
  }, [currentMonthActiveLeads, now]);

  // Percentages for Barcode Meters
  const totalPct = totalClinics > 0 ? Math.min(100, Math.max(15, totalClinics * 10)) : 10;
  const walkthroughsPct = totalClinics > 0 ? Math.round((walkthroughsReady / totalClinics) * 100) : 0;
  const outreachPct = totalClinics > 0 ? Math.round((inOutreach / totalClinics) * 100) : 0;
  const followUpPct = totalClinics > 0 ? Math.round((needsFollowUp / totalClinics) * 100) : 0;

  // 5. Priority Clinics Stage-Progress (Top 6 high-intent active leads, real 7-step stage progress)
  const pipelineRows = useMemo(() => {
    const sorted = [...activeLeads].sort(
      (a, b) => (b.intent_score || b.fit_score || 0) - (a.intent_score || a.fit_score || 0)
    );
    const topLeads = sorted.slice(0, 6);

    const milestoneStages: Record<number, string> = {
      1: "Discovered",
      2: "Demo Ready",
      3: "Approved",
      4: "Pitch Sent",
      5: "Demo Viewed",
      6: "Replied / Warm",
      7: "Won",
    };

    return topLeads.map((lead) => {
      let stageStep = 1;
      if (isLeadWon(lead) || lead.stage_id === 7) {
        stageStep = 7;
      } else if (lead.stage_id && lead.stage_id >= 1 && lead.stage_id <= 6) {
        stageStep = lead.stage_id;
      } else if (lead.packages?.some((p) => Boolean(p.video_file_path))) {
        stageStep = 2;
      }
      const milestone = milestoneStages[stageStep] || "Discovered";
      const fitScore = Math.min(100, Math.max(0, Math.round(lead.intent_score || lead.fit_score || 0)));
      const initials =
        lead.name
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase())
          .join("") || "CL";

      const rawTs = lead.updated_at || lead.created_at;
      const updatedLabel = rawTs
        ? new Date(rawTs).toLocaleDateString("en-IN", { month: "short", day: "numeric" })
        : "Recently";

      return {
        id: lead.id,
        name: lead.name,
        locality: lead.locality || lead.city || "Delhi NCR",
        milestone,
        stageStep,
        fitScore,
        nextAction: lead.next_action || `Updated ${updatedLabel}`,
        avatar: initials,
      };
    });
  }, [activeLeads]);

  // 6. Upcoming Follow-Ups: Surface only leads that saw the demo, replied, or are due for follow-up
  const upcomingFollowUps = useMemo(() => {
    const qualifiedLeads = activeLeads.filter((l) => {
      const sawDemo =
        l.stage_id === 5 ||
        l.stage_slug === "viewed_demo" ||
        l.events?.some((e) => e.event_type === "page_view" || e.event_type === "demo_view");
      const hasReplied =
        l.stage_id === 6 ||
        l.stage_slug === "replied" ||
        l.status === "REPLIED" ||
        l.messages?.some((m) => m.direction === "inbound");
      const isDueOrScheduled = Boolean(
        l.needs_followup ||
        l.next_followup_at ||
        l.next_action_due_at ||
        l.next_action
      );

      return Boolean(sawDemo || hasReplied || isDueOrScheduled);
    });

    const sorted = [...qualifiedLeads].sort((a, b) => {
      const aTime = a.next_followup_at
        ? new Date(a.next_followup_at).getTime()
        : a.next_action_due_at
        ? new Date(a.next_action_due_at).getTime()
        : Infinity;
      const bTime = b.next_followup_at
        ? new Date(b.next_followup_at).getTime()
        : b.next_action_due_at
        ? new Date(b.next_action_due_at).getTime()
        : Infinity;
      return aTime - bTime;
    });

    return sorted.slice(0, 4).map((l) => {
      const effectiveDueStr = l.next_followup_at || l.next_action_due_at;
      const dueDate = effectiveDueStr ? new Date(effectiveDueStr) : now;
      const dateStr = effectiveDueStr
        ? dueDate.toLocaleString("en-US", { month: "short", day: "numeric" })
        : "Pending";
      const dayStr = effectiveDueStr
        ? dueDate.toLocaleString("en-US", { weekday: "short" })
        : "--";
      const initials =
        l.name
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase())
          .join("") || "CL";

      const title =
        l.next_action ||
        (l.stage_id === 5 || l.stage_slug === "viewed_demo"
          ? "Hot: Demo viewed, follow-up due"
          : l.stage_id === 6 || l.stage_slug === "replied"
          ? "Replied: Follow-up needed"
          : "Follow up scheduled");

      return {
        id: l.id,
        date: dateStr,
        day: dayStr,
        title,
        clinic: l.name,
        avatar: initials,
      };
    });
  }, [activeLeads, now]);

  // 7. Recent Activity Feed from real events & liveFeed (no fake views or actions)
  const recentActivities = useMemo(() => {
    const acts: Array<{
      id: string | number;
      actor: string;
      action: string;
      target: string;
      time: string;
      avatar: string;
    }> = [];

    // Real SSE liveFeed if available
    if (liveFeed && liveFeed.length > 0) {
      liveFeed.slice(0, 3).forEach((feed, idx) => {
        acts.push({
          id: `feed-${idx}`,
          actor: "Autopilot",
          action: feed,
          target: "",
          time: "Just now",
          avatar: "AP",
        });
      });
    }

    // Real events from leads
    activeLeads.forEach((l) => {
      const initials =
        l.name
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase())
          .join("") || "CL";

      if (l.events && l.events.length > 0) {
        l.events.slice(0, 2).forEach((e) => {
          acts.push({
            id: `ev-${e.id}`,
            actor: l.doctor_name || l.name,
            action:
              e.event_type === "page_view"
                ? "viewed demo hero on"
                : e.event_type === "design_choice"
                ? `selected ${e.design_chosen || "modern"} preview on`
                : "interacted with demo on",
            target: l.name,
            time: "Today",
            avatar: initials,
          });
        });
      }
      if (l.messages && l.messages.length > 0) {
        l.messages.slice(0, 2).forEach((m) => {
          acts.push({
            id: `msg-${m.id}`,
            actor: m.direction === "outbound" ? "WhatsApp Engine" : l.doctor_name || l.name,
            action: m.direction === "outbound" ? "delivered pitch to" : "replied to pitch for",
            target: l.name,
            time: "Recent",
            avatar: initials,
          });
        });
      }
    });

    return acts.slice(0, 3);
  }, [activeLeads, liveFeed]);

  return (
    <div className="space-y-2.5 sm:space-y-3 max-w-[1600px] mx-auto pb-4">
      {/* 1. Super-Compact Single Top Row */}
      <div className="flex items-center justify-between gap-3 shrink-0 h-7">
        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-sm font-bold text-[#111827] dark:text-white">
            {greeting}
          </span>
        </div>

        {/* Right Header Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/[0.08] text-[10px] font-semibold text-slate-700 dark:text-zinc-200 shadow-xs cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>{dateRange}</span>
            <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
          </div>

          <button
            type="button"
            onClick={() => setNewLeadModalOpen(true)}
            className="flex items-center gap-1 px-3 py-1 rounded-xl bg-[#111827] hover:bg-[#1f2937] text-white dark:bg-white dark:text-[#111827] dark:hover:bg-slate-100 text-[11px] font-bold shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      <DashboardKpiRow
        totalClinics={totalClinics}
        totalLostCount={totalLostCount}
        walkthroughsReady={walkthroughsReady}
        inOutreach={inOutreach}
        needsFollowUp={needsFollowUp}
        totalPct={totalPct}
        walkthroughsPct={walkthroughsPct}
        outreachPct={outreachPct}
        followUpPct={followUpPct}
      />

      {/* 3. Row 2: Outreach Activity Combo Chart (8 Cols) + Clinics by Stage Donut (4 Cols) */}
      <DashboardCharts leads={leads} setActiveTab={setActiveTab} />

      <DashboardBottomRow
        pipelineRows={pipelineRows}
        upcomingFollowUps={upcomingFollowUps}
        recentActivities={recentActivities}
        setActiveTab={setActiveTab}
      />
    </div>
  );
}
