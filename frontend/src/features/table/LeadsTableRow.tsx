"use client";

import React from "react";
import { ChevronRight, MapPin } from "lucide-react";
import {
  TableLead,
  deriveOutreachSentAt,
  formatDate,
  formatDoctorName,
  isLeadSent,
} from "./leadsTableHelpers";

interface LeadsTableRowProps {
  lead: TableLead;
  index: number;
  measureElement: (node: Element | null) => void;
  isSelected: boolean;
  onSelectLead: (id: number) => void;
  onToggleSelect: (id: number) => void;
}

export function LeadsTableRow({
  lead,
  index,
  measureElement,
  isSelected,
  onSelectLead,
  onToggleSelect,
}: LeadsTableRowProps) {
  const batchId: string | undefined = lead.custom_fields?.batch_id;
  const sentAt = deriveOutreachSentAt(lead);
  const isSent = isLeadSent(lead);
  const intentDot =
    (lead.intent_score ?? 0) >= 8
      ? "bg-emerald-500"
      : (lead.intent_score ?? 0) >= 5
      ? "bg-amber-500"
      : "bg-slate-400";

  return (
    <tr
      data-index={index}
      ref={measureElement}
      onClick={() => onSelectLead(lead.id)}
      className={`hover:bg-slate-50/80 dark:hover:bg-white/[0.03] cursor-pointer transition-colors group ${
        isSelected ? "bg-indigo-50/40 dark:bg-indigo-950/20" : ""
      }`}
    >
      <td className="py-2.5 px-3 w-8" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          aria-label={`Select ${lead.name}`}
          checked={isSelected}
          onChange={() => onToggleSelect(lead.id)}
          className="rounded border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer w-3.5 h-3.5"
        />
      </td>

      <td className="py-2.5 px-3 w-[190px] max-w-[190px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center font-semibold text-[11px] shrink-0">
            {lead.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate" title={lead.name}>
              {lead.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate" title={formatDoctorName(lead.doctor_name)}>
              {formatDoctorName(lead.doctor_name)}
            </div>
          </div>
        </div>
      </td>

      <td className="py-2.5 px-2.5 text-slate-600 dark:text-zinc-300 max-w-[110px]">
        <div className="flex items-center gap-1 min-w-0">
          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
          <span className="truncate">{lead.locality || lead.city || "-"}</span>
        </div>
      </td>

      <td className="py-2.5 px-2.5 space-y-0.5 text-[11px] max-w-[115px]">
        {lead.primary_phone && (
          <div className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 font-mono whitespace-nowrap truncate">
            {lead.primary_phone}
          </div>
        )}
        {lead.instagram_handle && (
          <div className="text-[11px] text-slate-400 hover:text-zinc-900 dark:hover:text-white transition-colors truncate">
            @{lead.instagram_handle}
          </div>
        )}
        {!lead.primary_phone && !lead.instagram_handle && (
          <span className="text-slate-400 italic">-</span>
        )}
      </td>

      <td className="py-2.5 px-2.5 whitespace-nowrap">
        {batchId ? (
          <span className="bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.08] rounded-md px-1.5 py-0.5 text-[10px] font-mono font-medium whitespace-nowrap">
            {batchId}
          </span>
        ) : (
          <span className="text-slate-400 text-[10px] italic">-</span>
        )}
      </td>

      <td className="py-2.5 px-2.5 whitespace-nowrap">
        {isSent ? (
          <div className="flex flex-col gap-0.5 whitespace-nowrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-900/40 text-[10px] font-medium whitespace-nowrap w-fit">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              Sent
            </span>
            {sentAt && (
              <span className="text-[10px] text-slate-400 font-mono pl-0.5 whitespace-nowrap">
                {sentAt.slice(0, 10)}
              </span>
            )}
          </div>
        ) : (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-400 border border-slate-200/70 dark:border-white/[0.08] text-[10px] font-medium whitespace-nowrap">
            Unsent
          </span>
        )}
      </td>

      <td className="py-2.5 px-2.5 text-[11px] text-slate-500 dark:text-zinc-400 font-mono whitespace-nowrap">
        {lead.created_at ? formatDate(lead.created_at) : "-"}
      </td>

      <td className="py-2.5 px-2.5 whitespace-nowrap">
        <div className="flex items-center gap-1.5 flex-nowrap">
          <span className="bg-slate-100 dark:bg-white/[0.06] text-zinc-800 dark:text-zinc-200 font-mono font-medium px-1.5 py-0.5 rounded text-[10px] border border-slate-200/60 dark:border-white/[0.06] whitespace-nowrap">
            Fit {Math.min(100, Math.max(0, Math.round(lead.fit_score || 0)))}%
          </span>
          <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 flex items-center gap-1 whitespace-nowrap">
            <span className={`w-1.5 h-1.5 rounded-full ${intentDot} shrink-0`} />
            <span>{lead.intent_score}</span>
          </span>
        </div>
      </td>

      <td className="py-2.5 px-2.5 max-w-[140px]">
        <div
          className="text-slate-600 dark:text-zinc-300 truncate text-xs"
          title={lead.next_action || "None scheduled"}
        >
          {lead.next_action || "None scheduled"}
        </div>
      </td>

      <td className="py-2.5 px-3 text-right w-[92px] whitespace-nowrap">
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onSelectLead(lead.id);
            }}
            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 text-xs font-medium transition-colors cursor-pointer"
          >
            Inspect
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-zinc-900 dark:group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
        </div>
      </td>
    </tr>
  );
}
