"use client";

import React from "react";
import { Archive, X } from "lucide-react";

interface LeadsTableBatchBarProps {
  selectedCount: number;
  stages: Array<{ id: number; name: string }>;
  onMoveStage: (stageId: number) => void;
  onArchive: () => void;
  onClear: () => void;
}

export function LeadsTableBatchBar({
  selectedCount,
  stages,
  onMoveStage,
  onArchive,
  onClear,
}: LeadsTableBatchBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-zinc-900/95 dark:bg-zinc-800/95 backdrop-blur-md text-white px-5 py-3 rounded-2xl shadow-2xl border border-zinc-700/80 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
      <div className="flex items-center gap-2 pr-3 border-r border-zinc-700 text-xs font-semibold text-zinc-300">
        <span className="w-5 h-5 rounded-full bg-indigo-500 text-white flex items-center justify-center text-[11px] font-bold">
          {selectedCount}
        </span>
        <span>selected</span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[11px] text-zinc-400 font-medium">Stage:</span>
        <select
          onChange={(e) => {
            const val = Number(e.target.value);
            if (val) onMoveStage(val);
          }}
          defaultValue=""
          aria-label="Move selected leads to stage"
          className="bg-zinc-800 hover:bg-zinc-700 text-xs text-white border border-zinc-700 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 cursor-pointer"
        >
          <option value="" disabled>
            Move to Stage...
          </option>
          {stages.map((st) => (
            <option key={st.id} value={st.id}>
              {st.name}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={onArchive}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-xs font-medium transition-colors cursor-pointer"
      >
        <Archive className="w-3.5 h-3.5" />
        <span>Archive</span>
      </button>

      <button
        type="button"
        onClick={onClear}
        className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer ml-1"
        title="Deselect all"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
