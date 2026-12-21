"use client";

import React from "react";
import {
  Terminal,
  ChevronDown,
  ChevronUp,
  Trash2,
  Copy,
  Check,
  Search,
} from "lucide-react";

interface ConsoleHeaderBarProps {
  title: string;
  isRunning: boolean;
  isCollapsed: boolean;
  logsCount: number;
  levelFilter: "ALL" | "INFO" | "WARN" | "ERROR";
  setLevelFilter: (lvl: "ALL" | "INFO" | "WARN" | "ERROR") => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  copied: boolean;
  onCopy: () => void;
  onClear: () => void;
  onToggleCollapse: () => void;
  collapseTitleOpen: string;
  collapseTitleClosed: string;
}

export const ConsoleHeaderBar: React.FC<ConsoleHeaderBarProps> = ({
  title,
  isRunning,
  isCollapsed,
  logsCount,
  levelFilter,
  setLevelFilter,
  searchQuery,
  setSearchQuery,
  copied,
  onCopy,
  onClear,
  onToggleCollapse,
  collapseTitleOpen,
  collapseTitleClosed,
}) => (
  <div className="px-4 py-2.5 bg-zinc-900/90 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2.5 select-none">
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="p-1 rounded-md bg-zinc-800 text-zinc-300 shrink-0">
        <Terminal className="w-3.5 h-3.5" />
      </div>
      <span className="font-mono font-bold text-xs text-white tracking-wide uppercase truncate">
        {title}
      </span>

      {isRunning ? (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          STREAMING
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-zinc-800/80 border border-zinc-700/60 text-zinc-400 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
          IDLE
        </span>
      )}

      {isCollapsed && (
        <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline">
          ({logsCount} events logged)
        </span>
      )}
    </div>

    <div className="flex items-center gap-2 shrink-0">
      <div className="flex items-center p-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[10px] font-mono">
        {(["ALL", "INFO", "WARN", "ERROR"] as const).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setLevelFilter(lvl)}
            className={`px-2 py-0.5 rounded-md font-semibold transition-all cursor-pointer ${
              levelFilter === lvl
                ? lvl === "ERROR"
                  ? "bg-rose-600 text-white"
                  : lvl === "WARN"
                  ? "bg-amber-600 text-white"
                  : "bg-zinc-700 text-white font-bold"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {lvl}
          </button>
        ))}
      </div>

      <div className="relative hidden md:block w-32">
        <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter logs..."
          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-6 pr-2 py-1 text-[11px] font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-700"
        />
      </div>

      <button
        type="button"
        onClick={onCopy}
        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
        title="Copy logs to clipboard"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      </button>

      <button
        type="button"
        onClick={onClear}
        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
        title="Clear visible logs"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={onToggleCollapse}
        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
        title={isCollapsed ? collapseTitleOpen : collapseTitleClosed}
      >
        {isCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
      </button>
    </div>
  </div>
);
