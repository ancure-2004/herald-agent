"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  ArrowDown,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Database,
  Send,
  Mail,
  MessageCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { env } from "@/config/env";
import { OutreachConsoleSidebar, OUTREACH_PIPELINE_STEPS } from "./OutreachConsoleSidebar";
import { ConsoleHeaderBar } from "../ConsoleHeaderBar";

export interface OutreachLogEntry {
  id?: number;
  seq: number;
  source?: string;
  service: string;
  level: string;
  lead_id?: number | null;
  message: string;
  line?: string;
  created_at?: string;
  timestamp?: string;
}

export interface OutreachConsoleProps {
  activeBatchId: string;
  channelTab: "whatsapp" | "email" | "instagram";
  onChannelTabChange: (channel: "whatsapp" | "email" | "instagram") => void;
  allowedChannels?: string[];
  dryRunMode: boolean;
  isOutreachRunning: boolean;
  activeOutreachChannel?: string | null;
  handleSimulateSend: (channel: "WA" | "EMAIL" | "FALLBACK") => void;
  handleStopAutomation: () => void;
  waSent: number;
  waLimit: number;
  waPct: number;
  waTargetLabel: string;
  emailSent: number;
  emailLimit: number;
  emailPct: number;
  emailTargetLabel: string;
  igSent: number;
  igLimit: number;
  igPct: number;
  igTargetLabel: string;
  isOpen?: boolean;
  onToggleOpen?: () => void;
}

export const OutreachConsole: React.FC<OutreachConsoleProps> = ({
  channelTab,
  onChannelTabChange,
  allowedChannels,
  dryRunMode,
  isOutreachRunning,
  activeOutreachChannel,
  handleSimulateSend,
  handleStopAutomation,
  waSent,
  waLimit,
  waPct,
  waTargetLabel,
  emailSent,
  emailLimit,
  emailPct,
  emailTargetLabel,
  igSent,
  igLimit,
  igPct,
  igTargetLabel,
  isOpen: propIsOpen,
  onToggleOpen,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(true);
  const isCollapsed = propIsOpen !== undefined ? !propIsOpen : !internalIsOpen;

  const [logs, setLogs] = useState<OutreachLogEntry[]>([]);
  const [levelFilter, setLevelFilter] = useState<"ALL" | "INFO" | "WARN" | "ERROR">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [newLogsCount, setNewLogsCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [expandedSqlIds, setExpandedSqlIds] = useState<Set<number | string>>(new Set());

  const [, setConnectionStatus] = useState<"streaming" | "reconnecting" | "offline">("streaming");
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const seenSeqsRef = useRef<Set<number>>(new Set());

  const configuredChannels = useMemo(() => {
    const raw = allowedChannels && allowedChannels.length > 0
      ? allowedChannels
      : ["whatsapp", "email", "instagram"];
    const normalized = raw.map((c) => c.toLowerCase());
    return (
      [
        { id: "whatsapp" as const, label: "WhatsApp", icon: Send, color: "text-emerald-400" },
        { id: "email" as const, label: "Email", icon: Mail, color: "text-sky-400" },
        { id: "instagram" as const, label: "Instagram", icon: MessageCircle, color: "text-pink-400" },
      ]
    ).filter((item) =>
      normalized.some(
        (c) =>
          c === item.id ||
          (c === "wa" && item.id === "whatsapp") ||
          (c === "mail" && item.id === "email") ||
          (c === "ig" && item.id === "instagram")
      )
    );
  }, [allowedChannels]);

  useEffect(() => {
    if (configuredChannels.length > 0 && !configuredChannels.some((c) => c.id === channelTab)) {
      onChannelTabChange(configuredChannels[0].id);
    }
  }, [configuredChannels, channelTab, onChannelTabChange]);

  const isWaRunning = activeOutreachChannel === "whatsapp";
  const isEmailRunning = activeOutreachChannel === "email";
  const isIgRunning = activeOutreachChannel === "instagram";

  const toggleCollapse = () => {
    if (onToggleOpen) {
      onToggleOpen();
    } else {
      setInternalIsOpen((prev) => !prev);
    }
  };

  const fetchLogs = useCallback(async () => {
    try {
      const res = await apiFetch<OutreachLogEntry[] | { logs: OutreachLogEntry[]; latest_seq: number }>(
        "/api/terminal/logs?service=outreach&limit=150"
      );
      const items: OutreachLogEntry[] = Array.isArray(res) ? res : res?.logs || [];
      const seen = new Set<number>();
      items.forEach((item) => {
        if (typeof item.seq === "number") seen.add(item.seq);
      });
      seenSeqsRef.current = seen;
      setLogs(items);
    } catch {
      // Backend may be offline or starting up
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    let es: EventSource | null = null;
    let isCancelled = false;

    try {
      es = new EventSource(`${env.NEXT_PUBLIC_API_BASE_URL}/api/events`);

      es.onopen = () => {
        if (!isCancelled) setConnectionStatus("streaming");
      };

      es.onerror = () => {
        if (!isCancelled) setConnectionStatus("reconnecting");
      };

      es.addEventListener("terminal_log", (e: MessageEvent) => {
        if (isCancelled) return;
        try {
          const entry: OutreachLogEntry = JSON.parse(e.data);
          const s = (entry.service || "").toLowerCase();
          if (s && !["outreach", "closer", "whatsapp", "email", "instagram", "system"].includes(s)) {
            return;
          }
          if (typeof entry.seq === "number" && seenSeqsRef.current.has(entry.seq)) {
            return;
          }
          if (typeof entry.seq === "number") {
            seenSeqsRef.current.add(entry.seq);
          }
          setLogs((prev) => [...prev.slice(-250), entry]);
          if (!autoScroll) {
            setNewLogsCount((c) => c + 1);
          }
        } catch {
          // Ignore malformed message
        }
      });
    } catch {
      setConnectionStatus("offline");
    }

    return () => {
      isCancelled = true;
      if (es) es.close();
    };
  }, [autoScroll]);

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const distanceFromBottom = scrollHeight - (scrollTop + clientHeight);
    if (distanceFromBottom > 35 && autoScroll) {
      setAutoScroll(false);
    } else if (distanceFromBottom <= 10 && !autoScroll) {
      setAutoScroll(true);
      setNewLogsCount(0);
    }
  };

  useEffect(() => {
    if (autoScroll && scrollContainerRef.current && !isCollapsed) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll, isCollapsed]);

  const resumeAutoScroll = () => {
    setAutoScroll(true);
    setNewLogsCount(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (levelFilter !== "ALL") {
        const lvl = (log.level || "").toUpperCase();
        if (lvl !== levelFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const text = `${log.message || ""} ${log.line || ""}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [logs, levelFilter, searchQuery]);

  const activeStageIndex = useMemo(() => {
    if (!isOutreachRunning) {
      return logs.length > 0 ? 5 : 0;
    }
    const recent = logs.slice(-15).reverse();
    for (const log of recent) {
      const msg = (log.message || log.line || "").toLowerCase();
      if (OUTREACH_PIPELINE_STEPS[4].keywords.some((k) => msg.includes(k))) return 4;
      if (OUTREACH_PIPELINE_STEPS[3].keywords.some((k) => msg.includes(k))) return 3;
      if (OUTREACH_PIPELINE_STEPS[2].keywords.some((k) => msg.includes(k))) return 2;
      if (OUTREACH_PIPELINE_STEPS[1].keywords.some((k) => msg.includes(k))) return 1;
    }
    return 0;
  }, [isOutreachRunning, logs]);

  const handleCopyLogs = () => {
    const text = filteredLogs
      .map((l) => {
        const ts = l.timestamp ? new Date(l.timestamp).toLocaleTimeString() : "";
        const lvl = (l.level || "INFO").toUpperCase();
        return `[${ts}] [${lvl}] ${l.message || l.line || ""}`;
      })
      .join("\n");

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClearLogs = () => {
    setLogs([]);
    setNewLogsCount(0);
    apiFetch("/api/terminal/clear?service=outreach", { method: "POST" }).catch(() => {});
  };

  const toggleSqlExpand = (id: number | string) => {
    setExpandedSqlIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="w-full rounded-2xl bg-zinc-950 text-zinc-200 border border-zinc-800/90 shadow-lg overflow-hidden transition-all duration-300">
      <ConsoleHeaderBar
        title="AUTOMATION TERMINAL"
        isRunning={isOutreachRunning}
        isCollapsed={isCollapsed}
        logsCount={logs.length}
        levelFilter={levelFilter}
        setLevelFilter={setLevelFilter}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        copied={copied}
        onCopy={handleCopyLogs}
        onClear={handleClearLogs}
        onToggleCollapse={toggleCollapse}
        collapseTitleOpen="Expand Terminal"
        collapseTitleClosed="Collapse Terminal"
      />

      {!isCollapsed && (
        <div className="grid grid-cols-12 min-h-[260px] border-t border-zinc-800/60 divide-y lg:divide-y-0 lg:divide-x divide-zinc-800/80">
          <div className="col-span-12 lg:col-span-8 p-3.5 font-mono text-xs overflow-y-auto relative flex flex-col justify-between max-h-[320px]">
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto space-y-1 pr-1 max-h-[280px] select-text"
            >
              {filteredLogs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-zinc-500 italic text-center">
                  <Database className="w-5 h-5 mb-1.5 text-zinc-600" />
                  <span>Waiting for incoming outreach automation events on stream...</span>
                </div>
              ) : (
                filteredLogs.map((log, idx) => {
                  const key = log.id ? `log-${log.id}` : `seq-${log.seq || idx}`;
                  const ts = log.timestamp
                    ? new Date(log.timestamp).toLocaleTimeString()
                    : log.created_at
                    ? new Date(log.created_at).toLocaleTimeString()
                    : "";
                  const lvl = (log.level || "INFO").toUpperCase();
                  const rawMsg = log.message || log.line || "";

                  let icon = <span className="text-zinc-500">▸</span>;
                  if (lvl === "ERROR") {
                    icon = <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 inline" />;
                  } else if (lvl === "WARN") {
                    icon = <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 inline" />;
                  } else if (
                    rawMsg.toLowerCase().includes("sent") ||
                    rawMsg.toLowerCase().includes("complete") ||
                    rawMsg.toLowerCase().includes("success") ||
                    rawMsg.toLowerCase().includes("dispatched")
                  ) {
                    icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 inline" />;
                  }

                  const isLargeDump =
                    (rawMsg.includes("parameters: [") ||
                      rawMsg.includes("parameters: {") ||
                      rawMsg.includes("INSERT INTO") ||
                      rawMsg.includes("UPDATE leads")) &&
                    rawMsg.length > 90;

                  const isExpanded = expandedSqlIds.has(log.id ?? idx);
                  const displayMsg = isLargeDump && !isExpanded ? rawMsg.slice(0, 90) + "..." : rawMsg;

                  return (
                    <div key={key} className="flex items-start gap-2 leading-relaxed break-all">
                      {ts && <span className="text-zinc-500 select-none shrink-0">[{ts}]</span>}
                      <span className="shrink-0">{icon}</span>
                      <span className="flex-1 text-zinc-300">
                        {displayMsg}
                        {isLargeDump && (
                          <button
                            type="button"
                            onClick={() => toggleSqlExpand(log.id ?? idx)}
                            className="ml-2 text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold underline cursor-pointer"
                          >
                            {isExpanded ? "[Hide raw query]" : "[Show raw query]"}
                          </button>
                        )}
                        {isLargeDump && isExpanded && (
                          <div className="mt-1 p-2 rounded bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-400 whitespace-pre-wrap">
                            {rawMsg}
                          </div>
                        )}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {!autoScroll && newLogsCount > 0 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
                <button
                  type="button"
                  onClick={resumeAutoScroll}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white font-mono text-[11px] font-semibold shadow-lg border border-zinc-700 transition-all cursor-pointer animate-bounce"
                >
                  <ArrowDown className="w-3 h-3 text-emerald-400" />
                  <span>Auto-scroll paused ({newLogsCount} new) - Resume</span>
                </button>
              </div>
            )}
          </div>

          <OutreachConsoleSidebar
            configuredChannels={configuredChannels} channelTab={channelTab} onChannelTabChange={onChannelTabChange}
            activeStageIndex={activeStageIndex} isOutreachRunning={isOutreachRunning}
            isWaRunning={isWaRunning} isEmailRunning={isEmailRunning} isIgRunning={isIgRunning}
            dryRunMode={dryRunMode} handleSimulateSend={handleSimulateSend} handleStopAutomation={handleStopAutomation}
            waSent={waSent} waLimit={waLimit} waPct={waPct} waTargetLabel={waTargetLabel}
            emailSent={emailSent} emailLimit={emailLimit} emailPct={emailPct} emailTargetLabel={emailTargetLabel}
            igSent={igSent} igLimit={igLimit} igPct={igPct} igTargetLabel={igTargetLabel}
          />
        </div>
      )}
    </div>
  );
};
