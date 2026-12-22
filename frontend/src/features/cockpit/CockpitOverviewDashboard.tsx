"use client";

import React from "react";
import { useCockpitOverview } from "./overview/useCockpitOverview";
import { OverviewTopRow } from "./overview/OverviewTopRow";
import { OverviewReadinessCard } from "./overview/OverviewReadinessCard";
import { OverviewMiddleRow } from "./overview/OverviewMiddleRow";
import { OverviewBottomRow } from "./overview/OverviewBottomRow";

export type { AttentionCard } from "./overview/overviewHelpers";

interface CockpitOverviewDashboardProps {
  onNavigate: (tab: "attention" | "discovery" | "factory" | "outreach") => void;
}

export const CockpitOverviewDashboard: React.FC<CockpitOverviewDashboardProps> = ({
  onNavigate,
}) => {
  const overview = useCockpitOverview();
  return (
    <div className="w-full max-w-[1480px] mx-auto space-y-3.5 pb-2 font-sans selection:bg-[#1C1D1F] selection:text-white">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <OverviewTopRow {...overview} onNavigate={onNavigate} />
        <OverviewReadinessCard {...overview} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <OverviewMiddleRow {...overview} onNavigate={onNavigate} />
      </div>
      <OverviewBottomRow {...overview} onNavigate={onNavigate} />
    </div>
  );
};
