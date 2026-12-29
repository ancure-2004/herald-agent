import { useState } from "react";
import type { TerminalLogEntry } from "../components/ui/LiveLogTerminalTypes";

export type RunEventKind = "discover" | "demo" | "record" | "outbox.send";
export type RunEventStatus = "running" | "completed" | "failed" | "cancelled";

export interface RunEventPayload {
  run_id?: string | number | null;
  kind?: string;
  status?: string;
  message?: string;
  step?: string;
  timestamp?: string;
  lead_id?: number | null;
  hustle_id?: number;
  seq?: number;
}

export interface RunEventState {
  activeBadge: string | null;
  activeKind: RunEventKind | null;
  activeRunId: string | null;
  lastLog: TerminalLogEntry | null;
}

const RUN_KIND_META: Record<RunEventKind, { label: string; service: string }> = {
  "outbox.send": { label: "Outreach Sending", service: "outreach" },
  discover: { label: "Discovery Running", service: "discovery" },
  demo: { label: "Demo Factory Running", service: "building" },
  record: { label: "Recording Walkthrough", service: "building" },
};

const VALID_STATUSES = new Set<RunEventStatus>(["running", "completed", "failed", "cancelled"]);
const TERMINAL_STATUSES = new Set<RunEventStatus>(["completed", "failed", "cancelled"]);

export function initialRunEventState(): RunEventState {
  return {
    activeBadge: null,
    activeKind: null,
    activeRunId: null,
    lastLog: null,
  };
}

function isRunEventKind(value: unknown): value is RunEventKind {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(RUN_KIND_META, value);
}

function isRunEventStatus(value: unknown): value is RunEventStatus {
  return typeof value === "string" && VALID_STATUSES.has(value as RunEventStatus);
}

function levelForStatus(status: RunEventStatus): "INFO" | "WARN" | "ERROR" {
  if (status === "failed") return "ERROR";
  if (status === "cancelled") return "WARN";
  return "INFO";
}

let syntheticSeq = -1;

export function reduceRunEvent(state: RunEventState, raw: unknown): RunEventState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return state;
  }

  const payload = raw as RunEventPayload;
  if (!isRunEventKind(payload.kind) || !isRunEventStatus(payload.status)) {
    return state;
  }

  const meta = RUN_KIND_META[payload.kind];
  const runId =
    payload.run_id !== undefined && payload.run_id !== null ? String(payload.run_id) : null;
  const messageText =
    typeof payload.message === "string" && payload.message.trim().length > 0
      ? payload.message.trim()
      : `${meta.label} (${payload.status}${payload.step ? `: ${payload.step}` : ""})`;

  const seq = typeof payload.seq === "number" ? payload.seq : syntheticSeq--;
  const lastLog: TerminalLogEntry = {
    seq,
    source: "run_event",
    service: meta.service,
    level: levelForStatus(payload.status),
    lead_id: typeof payload.lead_id === "number" ? payload.lead_id : null,
    hustle_id: typeof payload.hustle_id === "number" ? payload.hustle_id : undefined,
    message: messageText,
    timestamp: typeof payload.timestamp === "string" ? payload.timestamp : new Date().toISOString(),
  };

  if (TERMINAL_STATUSES.has(payload.status)) {
    return {
      activeBadge: null,
      activeKind: null,
      activeRunId: null,
      lastLog,
    };
  }

  return {
    activeBadge: meta.label,
    activeKind: payload.kind,
    activeRunId: runId,
    lastLog,
  };
}

export type SSEEventSubscriber = (eventName: string, handler: (raw: unknown) => void) => void;

export interface UseRunEventStreamOptions {
  onLog?: (entry: TerminalLogEntry) => void;
  onActivity?: () => void;
}

export function useRunEventStream(
  subscribe: SSEEventSubscriber,
  options?: UseRunEventStreamOptions
): RunEventState {
  const [state, setState] = useState<RunEventState>(() => initialRunEventState());

  subscribe("run_event", (raw: unknown) => {
    setState((prev) => {
      const next = reduceRunEvent(prev, raw);
      if (next === prev) return prev;
      options?.onActivity?.();
      if (next.lastLog) {
        options?.onLog?.(next.lastLog);
      }
      return next;
    });
  });

  return state;
}
