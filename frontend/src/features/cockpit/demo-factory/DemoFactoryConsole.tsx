"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Trash2,
  Copy,
  Check,
  ArrowDown,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Database,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { env } from "@/config/env";
import { DemoFactoryPipelineGraph } from "./DemoFactoryPipelineGraph";

export interface BuildLogEntry {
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

export interface DemoFactoryConsoleProps {
  isBuildRunning: boolean;
  runsCount: number;
  readyRunsCount: number;
  buildingRunsCount: number;
  recordedVideosCount?: number;
  failedRunsCount?: number;
  activeStageHint?: 1 | 2 | 3 | 4 | 5 | null;
}

export const DemoFactoryConsole: React.FC<DemoFactoryConsoleProps> = ({
  isBuildRunning,
  runsCount,
  readyRunsCount,
  buildingRunsCount,
  recordedVideosCount,
  activeStageHint,
}) => {
  const [logs, setLogs] = useState<BuildLogEntry[]>([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const [newLogsCount, setNewLogsCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [isCleared, setIsCleared] = useState(false);

  const { pipelineMode, activeNode } = useMemo<{
    pipelineMode: "idle" | "running" | "completed";
    activeNode: 1 | 2 | 3 | 4 | 5 | null;
  }>(() => {
    const isRunning = isBuildRunning || buildingRunsCount > 0;

    let matchedStage: 1 | 2 | 3 | 4 | 5 | null = null;
    for (let i = logs.length - 1; i >= 0; i--) {
      const text = String(logs[i]?.message || logs[i]?.line || "");
      if (/\[demo-ready\]|demo_ready|outbox|attach.*crm/i.test(text)) matchedStage = 5;
      else if (/\[video\]|\[mp4\]|playwright|walkthrough|\.mp4|recording/i.test(text)) matchedStage = 4;
      else if (/\[audit\]|200 ok|http 200|route verif|verified/i.test(text)) matchedStage = 3;
      else if (/\[build\]|theme|compil|modern|premium|warm/i.test(text)) matchedStage = 2;
      else if (/\[research\]|scaffold|payload|schema|synthesiz/i.test(text)) matchedStage = 1;
      if (matchedStage !== null) break;
    }

    if (isRunning) {
      return { pipelineMode: "running", activeNode: matchedStage ?? activeStageHint ?? 1 };
    }
    if (logs.length > 0 && !isCleared) {
      return { pipelineMode: "completed", activeNode: null };
    }
    return { pipelineMode: "idle", activeNode: null };
  }, [isBuildRunning, buildingRunsCount, activeStageHint, logs, isCleared]);

  useEffect(() => {
    if (isBuildRunning || buildingRunsCount > 0) setIsCleared(false);
  }, [isBuildRunning, buildingRunsCount, logs.length]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const seenSeqsRef = useRef<Set<number>>(new Set());

  const fetchLogs = useCallback(async () => {
    try {
      const res = await apiFetch<BuildLogEntry[] | { logs: BuildLogEntry[]; latest_seq: number }>(
        "/api/terminal/logs?service=building&limit=200"
      );
      const items: BuildLogEntry[] = Array.isArray(res) ? res : res?.logs || [];
      const seen = new Set<number>();
      items.forEach((item) => {
        if (typeof item.seq === "number") seen.add(item.seq);
      });
      seenSeqsRef.current = seen;
      setLogs(items);
    } catch {
      // Backend initializing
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

      es.addEventListener("terminal_log", (e: MessageEvent) => {
        if (isCancelled) return;
        try {
          const entry: BuildLogEntry = JSON.parse(e.data);
          const svc = (entry.service || "").toLowerCase();
          const src = (entry.source || "").toLowerCase();
          const isBuildService =
            svc === "building" ||
            svc.includes("record") ||
            svc.includes("video") ||
            svc.includes("walkthrough") ||
            svc.includes("verify") ||
            src.includes("record") ||
            src.includes("video") ||
            src.includes("walkthrough") ||
            src.includes("build") ||
            src.includes("factory") ||
            src.includes("verify");
          if (entry.service && !isBuildService) {
            return;
          }
          if (typeof entry.seq === "number" && seenSeqsRef.current.has(entry.seq)) {
            return;
          }
          if (typeof entry.seq === "number") {
            seenSeqsRef.current.add(entry.seq);
          }
          setLogs((prev) => [...prev.slice(-300), entry]);
          if (!autoScroll) {
            setNewLogsCount((c) => c + 1);
          }
        } catch {
          // ignore parsing error
        }
      });
    } catch {
      // offline fallback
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
    if (autoScroll && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const resumeAutoScroll = () => {
    setAutoScroll(true);
    setNewLogsCount(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  };

  const handleCopyLogs = () => {
    const text = logs
      .map((l) => `[${l.timestamp || l.created_at || ""}] [${l.level}] ${l.message || l.line || ""}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClearLogs = () => {
    setLogs([]);
    setIsCleared(true);
    seenSeqsRef.current.clear();
    apiFetch("/api/terminal/clear?service=building", { method: "POST" }).catch(() => {});
  };

  return (
    <div className="grid grid-cols-12 gap-4 items-stretch">
      <DemoFactoryPipelineGraph
        pipelineMode={pipelineMode}
        activeNode={activeNode}
        runsCount={runsCount}
        readyRunsCount={readyRunsCount}
        recordedVideosCount={recordedVideosCount}
      />

      {/* Right Column: Minimal Log Box */}
      <div className="col-span-12 lg:col-span-5 relative h-[400px] rounded-2xl bg-zinc-950 border border-zinc-800/90 shadow-lg overflow-hidden">
        <div className="absolute top-3.5 right-6 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyLogs}
            className="bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 rounded-lg p-1.5 backdrop-blur-xs transition-colors cursor-pointer"
            title="Copy logs to clipboard"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleClearLogs}
            className="bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 rounded-lg p-1.5 backdrop-blur-xs transition-colors cursor-pointer"
            title="Clear visible logs"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto p-5 pr-20 space-y-2 select-text font-mono text-[11px] leading-relaxed text-zinc-300 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-zinc-800 [&::-webkit-scrollbar-thumb]:rounded-full"
        >
          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-zinc-500 italic text-center">
              <Database className="w-4 h-4 mb-1 text-zinc-600" />
              <span>Waiting for live build telemetry...</span>
            </div>
          ) : (
            logs.map((log, idx) => {
              const key = log.id ? `log-${log.id}` : `seq-${log.seq || idx}`;
              const ts = log.timestamp
                ? new Date(log.timestamp).toLocaleTimeString()
                : log.created_at
                ? new Date(log.created_at).toLocaleTimeString()
                : "";
              const lvl = (log.level || "INFO").toUpperCase();
              const rawMsg = log.message || log.line || "";

              let icon = <span className="text-zinc-600">▸</span>;
              if (lvl === "ERROR") {
                icon = <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 inline" />;
              } else if (lvl === "WARN") {
                icon = <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 inline" />;
              } else if (
                rawMsg.toLowerCase().includes("verified") ||
                rawMsg.toLowerCase().includes("success") ||
                rawMsg.toLowerCase().includes("ready") ||
                rawMsg.toLowerCase().includes("passed") ||
                rawMsg.toLowerCase().includes("complete")
              ) {
                icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 inline" />;
              }

              return (
                <div key={key} className="flex items-start gap-2 leading-relaxed break-all">
                  {ts && <span className="text-zinc-600 select-none shrink-0">[{ts}]</span>}
                  <span className="shrink-0">{icon}</span>
                  <span className="flex-1 text-zinc-300">{rawMsg}</span>
                </div>
              );
            })
          )}
        </div>

        {!autoScroll && newLogsCount > 0 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20">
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
    </div>
  );
};
