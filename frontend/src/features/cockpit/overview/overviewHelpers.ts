"use client";


export interface AttentionCard {
  id: number;
  lead_id: number;
  name: string;
  doctor_name: string;
  locality: string;
  city: string;
  primary_phone: string;
  preferred_channel: string;
  status: string;
  stage: string;
  stage_slug: string;
  next_action: string;
  next_action_due_at: string | null;
  needs_followup: boolean;
  fit_score: number;
  intent_score: number;
  prep_brief: string;
  last_call_summary: string;
  last_message_text: string;
  last_message_direction: string;
  attention_reason: string;
  urgency: string;
}

export interface AttentionData {
  followup_required: AttentionCard[];
  unreplied_messages: AttentionCard[];
  todays_actions: AttentionCard[];
  call_preparation: AttentionCard[];
}

export interface DailyTask {
  id: string;
  text: string;
  done: boolean;
}

export const DEFAULT_DAILY_TASKS: DailyTask[] = [
  { id: "task-1", text: "Review unreplied WhatsApp leads", done: false },
  { id: "task-2", text: "Record pending Clinic-{slug}.mp4 demos", done: false },
  { id: "task-3", text: "Run Discovery batch for NCR", done: false },
  { id: "task-4", text: "Follow up on hot demo views", done: false },
];

interface LeadLike {
  is_lost?: boolean;
  status?: string | null;
  stage_slug?: string | null;
  stage_rel?: { slug?: string | null; is_lost?: boolean } | null;
  stage?: string | null;
  stage_id?: number;
  do_not_contact?: boolean;
  is_archived?: boolean;
}

export function isLeadLost(lead: LeadLike | null | undefined): boolean {
  if (!lead) return false;
  if (lead.is_lost) return true;
  const status = (lead.status || "").toUpperCase();
  if (status === "CLOSED_LOST" || status === "LOST") return true;
  const stageSlug = (lead.stage_slug ?? lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (
    stageSlug === "lost" ||
    stageSlug === "closed_lost" ||
    stageSlug === "archived" ||
    stageSlug === "dnc" ||
    stageSlug.includes("lost")
  ) {
    return true;
  }
  if (lead.stage_rel?.is_lost) return true;
  if (lead.stage_id === 8) return true;
  if (Boolean(lead.do_not_contact)) return true;
  if (Boolean(lead.is_archived)) return true;
  return false;
}

export function exportTelemetryReport(params: {
  activeHustleId: number;
  totalClinics: number;
  phoneReadyCount: number;
  demosBuiltCount: number;
  dispatchedCount: number;
  dncBlockedCount: number;
  overallReadinessPct: number;
  bufferHealthPct: number;
  globalAutomationEnabled: boolean;
  cockpitState: unknown;
  attentionData: AttentionData | null;
  runs: unknown[];
}) {
  const payload = {
    exported_at: new Date().toISOString(),
    hustle_id: params.activeHustleId,
    summary: {
      total_clinics: params.totalClinics,
      phone_ready: params.phoneReadyCount,
      demos_built: params.demosBuiltCount,
      outreach_dispatched: params.dispatchedCount,
      dnc_blocked: params.dncBlockedCount,
      readiness_pct: params.overallReadinessPct,
      buffer_health_pct: params.bufferHealthPct,
      global_automation_active: params.globalAutomationEnabled,
    },
    cockpit_state: params.cockpitState,
    attention_queue: params.attentionData,
    recent_runs: params.runs.slice(0, 10),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `cockpit-telemetry-hustle-${params.activeHustleId}-${new Date().toISOString().split("T")[0]}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

