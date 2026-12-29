export type KpiDeltaDirection = "up" | "down" | "flat" | "new";

export interface KpiDelta {
  direction: KpiDeltaDirection;
  percentage: number | null;
  label: string;
}

export interface WindowCounts {
  current: number;
  previous: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_WINDOW_DAYS = 30;

export function computeKpiDelta(current: number, previous: number): KpiDelta {
  if (previous === 0) {
    if (current > 0) {
      return { direction: "new", percentage: null, label: "New" };
    }
    return { direction: "flat", percentage: 0, label: "—" };
  }

  const rawPct = ((current - previous) / previous) * 100;
  const percentage = Math.round(rawPct);

  if (percentage > 0) {
    return { direction: "up", percentage, label: `↑ ${percentage}%` };
  }
  if (percentage < 0) {
    return { direction: "down", percentage, label: `↓ ${Math.abs(percentage)}%` };
  }
  return { direction: "flat", percentage: 0, label: "0%" };
}

export function computeWindowCounts<T>(
  items: readonly T[],
  getTimestamp: (item: T) => string | number | Date | null | undefined,
  now: Date | number = Date.now(),
  windowDays: number = DEFAULT_WINDOW_DAYS,
): WindowCounts {
  const nowMs = typeof now === "number" ? now : now.getTime();
  const windowMs = windowDays * DAY_MS;
  const currentStart = nowMs - windowMs;
  const previousStart = nowMs - 2 * windowMs;

  let current = 0;
  let previous = 0;

  for (const item of items) {
    const raw = getTimestamp(item);
    if (raw == null || raw === "") continue;
    const ms =
      raw instanceof Date
        ? raw.getTime()
        : typeof raw === "number"
          ? raw
          : new Date(raw).getTime();
    if (!Number.isFinite(ms)) continue;
    if (ms > nowMs) continue;
    if (ms >= currentStart) {
      current += 1;
    } else if (ms >= previousStart) {
      previous += 1;
    }
  }

  return { current, previous };
}

export function computeWindowKpiDelta<T>(
  items: readonly T[],
  getTimestamp: (item: T) => string | number | Date | null | undefined,
  now: Date | number = Date.now(),
  windowDays: number = DEFAULT_WINDOW_DAYS,
): KpiDelta {
  const { current, previous } = computeWindowCounts(items, getTimestamp, now, windowDays);
  return computeKpiDelta(current, previous);
}

export interface KpiLead {
  created_at?: string | null;
  updated_at?: string | null;
  stage_id?: number | null;
  stage_slug?: string | null;
  status?: string | null;
  needs_followup?: boolean | null;
  next_followup_at?: string | null;
  next_action_due_at?: string | null;
  packages?: ReadonlyArray<{ video_file_path?: string | null }>;
  messages?: ReadonlyArray<{ direction?: string | null }>;
  events?: ReadonlyArray<{ event_type?: string | null }>;
}

export function getLeadTimestamp(lead: KpiLead): string | undefined {
  return lead?.created_at || lead?.updated_at || undefined;
}

export function isWalkthroughReady(lead: KpiLead): boolean {
  return Boolean(
    lead.packages?.some((p) => Boolean(p.video_file_path)) ||
      lead.stage_id === 2 ||
      lead.stage_id === 3,
  );
}

export function isInOutreach(lead: KpiLead): boolean {
  return Boolean(
    lead.messages?.some((m) => m.direction === "outbound") ||
      (lead.stage_id != null && lead.stage_id >= 4 && lead.stage_id <= 6),
  );
}

export function isNeedsFollowUp(lead: KpiLead, now: Date): boolean {
  const sawDemo =
    lead.stage_id === 5 ||
    lead.stage_slug === "viewed_demo" ||
    lead.events?.some((e) => e.event_type === "page_view" || e.event_type === "demo_view");
  const hasReplied =
    lead.stage_id === 6 ||
    lead.stage_slug === "replied" ||
    lead.status === "REPLIED" ||
    lead.messages?.some((m) => m.direction === "inbound");
  const isDue = Boolean(
    lead.needs_followup ||
      (lead.next_followup_at && new Date(lead.next_followup_at) <= now) ||
      (lead.next_action_due_at && new Date(lead.next_action_due_at) <= now),
  );
  return Boolean(sawDemo || hasReplied || isDue);
}

export function computeDashboardKpiDeltas(activeLeads: readonly KpiLead[], now: Date) {
  return {
    totalDelta: computeWindowKpiDelta(activeLeads, getLeadTimestamp, now),
    walkthroughsDelta: computeWindowKpiDelta(
      activeLeads.filter(isWalkthroughReady),
      getLeadTimestamp,
      now,
    ),
    outreachDelta: computeWindowKpiDelta(
      activeLeads.filter(isInOutreach),
      getLeadTimestamp,
      now,
    ),
    followUpDelta: computeWindowKpiDelta(
      activeLeads.filter((l) => isNeedsFollowUp(l, now)),
      getLeadTimestamp,
      now,
    ),
  };
}
