"use client";

import React from "react";
import { motion } from "framer-motion";

const CheckFilled = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className || "w-4 h-4 text-emerald-400"}
  >
    <path
      fillRule="evenodd"
      d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.74-5.25Z"
      clipRule="evenodd"
    />
  </svg>
);

const CheckOutline = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.75}
    stroke="currentColor"
    className={className || "w-4 h-4 text-zinc-600"}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
    />
  </svg>
);

export const PIPELINE_STEPS = [
  { id: "batch", label: "Queued locality batch", keywords: ["queue", "batch", "started", "starting"] },
  { id: "scrape", label: "Scraping Maps & clinic directories", keywords: ["scrap", "maps", "places", "directory", "search"] },
  { id: "normalize", label: "Normalizing Indian mobile numbers (+91)", keywords: ["phone", "normaliz", "+91", "mobile", "whatsapp"] },
  { id: "audit", label: "Auditing existing clinic websites", keywords: ["audit", "website", "site", "domain", "check"] },
  { id: "stage", label: "Staging qualified leads to buffer", keywords: ["stag", "qualified", "buffer", "saved", "complete"] },
];

interface DiscoveryConsoleStepsProps {
  activeStageIndex: number;
  isDiscovering: boolean;
  locality: string;
  isTestingMode: boolean;
  stagedCount: number;
  filteredCount: number;
}

export const DiscoveryConsoleSteps: React.FC<DiscoveryConsoleStepsProps> = ({
  activeStageIndex,
  isDiscovering,
  locality,
  isTestingMode,
  stagedCount,
  filteredCount,
}) => {
  return (
    <div className="col-span-12 lg:col-span-4 p-4 pb-5 flex flex-col justify-between bg-zinc-900/40">
      {/* Top: Discovery Steps Checklist */}
      <div>
        <div className="relative overflow-hidden [mask-image:linear-gradient(to_bottom,white_85%,transparent_100%)] pr-1">
          <div className="space-y-1.5 py-0.5">
            {PIPELINE_STEPS.map((step, idx) => {
              const isDone = activeStageIndex > idx;
              const isActive = isDiscovering ? activeStageIndex === idx : activeStageIndex > 0 && activeStageIndex === idx;
              const distance = Math.abs(idx - activeStageIndex);
              const opacity = isDone ? 0.85 : isActive ? 1 : Math.max(1 - distance * 0.28, 0.25);

              return (
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, y: -(idx * 4) }}
                  animate={{
                    opacity,
                    y: -(activeStageIndex * 2),
                  }}
                  transition={{ duration: 0.45, ease: "easeInOut" }}
                  className="flex items-center justify-between text-xs font-mono py-1 group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isDone ? (
                      <CheckFilled className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : isActive ? (
                      <div className="relative flex items-center justify-center w-4 h-4 shrink-0">
                        <span className="animate-ping absolute inline-flex h-3 w-3 rounded-full bg-emerald-400 opacity-60" />
                        <CheckOutline className="w-4 h-4 text-emerald-400 relative shrink-0" />
                      </div>
                    ) : (
                      <CheckOutline className="w-4 h-4 text-zinc-600 shrink-0" />
                    )}

                    <span
                      className={`truncate ${
                        isActive
                          ? "text-white font-bold drop-shadow-[0_0_8px_rgba(52,211,153,0.3)]"
                          : isDone
                          ? "text-zinc-300 font-medium"
                          : "text-zinc-500"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>

                  <span
                    className={`text-[10px] font-mono shrink-0 pl-2 ${
                      isActive
                        ? "text-emerald-400 font-bold"
                        : isDone
                        ? "text-zinc-400"
                        : "text-zinc-600"
                    }`}
                  >
                    {isDone ? "done" : isActive ? "active" : "wait"}
                  </span>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom: Run Metadata Key-Value Grid */}
      <div className="border-t border-zinc-800/80 pt-3 mt-3 space-y-1.5 text-xs font-mono">
        <div className="flex items-center justify-between text-zinc-400">
          <span className="text-zinc-500">Target Locality</span>
          <span className="text-zinc-200 font-semibold truncate max-w-[150px]">
            {locality || "Delhi NCR"}
          </span>
        </div>

        <div className="flex items-center justify-between text-zinc-400">
          <span className="text-zinc-500">Execution Mode</span>
          <span className={isTestingMode ? "text-amber-400 font-semibold" : "text-emerald-400 font-semibold"}>
            {isTestingMode ? "Test Sandbox" : "Live Production"}
          </span>
        </div>

        <div className="flex items-center justify-between text-zinc-400">
          <span className="text-zinc-500">Staged / Cap</span>
          <span className="text-zinc-200 font-semibold">
            {stagedCount} <span className="text-zinc-500">/ 210</span>
          </span>
        </div>

        <div className="flex items-center justify-between text-zinc-400">
          <span className="text-zinc-500">Dropped</span>
          <span className="text-zinc-300">
            {filteredCount} filtered
          </span>
        </div>
      </div>
    </div>
  );
};
