"use client";

import React from "react";
import type { TerminalLogEntry } from "./LiveLogTerminalTypes";

interface LiveLogTerminalBodyProps {
  filteredLogs: TerminalLogEntry[];
  compact?: boolean;
}

export function LiveLogTerminalBody({ filteredLogs, compact = false }: LiveLogTerminalBodyProps) {
  return (
    <>
            {filteredLogs.length === 0 ? (
              <div className="text-slate-500 py-6 text-center italic">
                Waiting for incoming events on stream...
              </div>
            ) : (
              filteredLogs.map((log, idx) => {
                const s = (log.service || "SYSTEM").toLowerCase();
                const lvl = (log.level || "info").toLowerCase();
                const ts = log.timestamp
                  ? new Date(log.timestamp).toLocaleTimeString()
                  : log.created_at
                  ? new Date(log.created_at).toLocaleTimeString()
                  : "";

                let badgeColor = "bg-white/[0.06] border-white/[0.08] text-slate-300";
                if (lvl === "warn") badgeColor = "bg-amber-500/15 border-amber-500/30 text-amber-300";
                if (lvl === "error") badgeColor = "bg-rose-500/20 border-rose-500/30 text-rose-300 font-bold";

                let serviceColor = "text-slate-400";
                if (s === "discovery") serviceColor = "text-indigo-400";
                if (s === "building" || s === "demo-factory") serviceColor = "text-amber-400";
                if (s === "outreach") serviceColor = "text-emerald-400";
                if (s === "autopilot") serviceColor = "text-sky-400";

                return (
                  <div key={log.id ? `log-${log.id}` : `seq-${log.seq || idx}`} className="flex items-start gap-2 break-all">
                    {ts && <span className="text-slate-600 select-none shrink-0">[{ts}]</span>}
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono border shrink-0 ${badgeColor}`}>
                      {lvl.toUpperCase()}
                    </span>
                    <span className={`font-bold shrink-0 ${serviceColor}`}>
                      [{s.toUpperCase()}]
                    </span>
                    {log.lead_id && (
                      <span className="text-slate-500 text-[10px] shrink-0 font-mono">
                        #{log.lead_id}
                      </span>
                    )}
                    <span className="flex-1 text-slate-200 whitespace-pre-wrap">{log.message || log.line}</span>
                  </div>
                );
              })
            )}
    </>
  );
}
