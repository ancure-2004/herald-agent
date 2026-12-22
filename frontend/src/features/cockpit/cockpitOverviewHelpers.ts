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

export function isLeadLost(lead: Record<string, unknown> | null | undefined): boolean {
  if (!lead) return false;
  if (lead.is_lost) return true;
  const status = String(lead.status || "").toUpperCase();
  if (status === "CLOSED_LOST" || status === "LOST") return true;
  const stageRel = lead.stage_rel as Record<string, unknown> | undefined;
  const stageSlug = String(lead.stage_slug ?? stageRel?.slug ?? lead.stage ?? "").toLowerCase();
  if (
    stageSlug === "lost" ||
    stageSlug === "closed_lost" ||
    stageSlug === "archived" ||
    stageSlug === "dnc" ||
    stageSlug.includes("lost")
  ) {
    return true;
  }
  if (stageRel?.is_lost) return true;
  if (lead.stage_id === 8) return true;
  if (Boolean(lead.do_not_contact)) return true;
  if (Boolean(lead.is_archived)) return true;
  return false;
}

