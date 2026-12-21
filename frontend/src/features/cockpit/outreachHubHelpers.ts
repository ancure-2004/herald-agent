import { apiFetch } from "@/lib/api/client";

export interface BatchInfo {
  batch_id: string;
  total: number;
  ready_unsent: number;
  sent: number;
  followup_count?: number;
  followup_due_today?: number;
  followup_overdue?: number;
  followup_upcoming?: number;
  stage_counts: Record<string, number>;
  is_all_lost?: boolean;
  lost_count?: number;
  demo_ready_count?: number;
}

export interface BatchMeta {
  batch_size: number;
  batches: BatchInfo[];
  active_batch_id: string;
}

/** Shape of a clinic entry returned by /api/batch */
export interface BatchClinic {
  id: number;
  name: string;
  doctor: string;
  locality?: string;
  city?: string;
  primary_phone?: string;
  phone?: string;
  ig_handle?: string;
  email?: string;
  is_sent: boolean;
  batch_id: string;
  target_channel: string;
  slug?: string;
  stage_slug?: string;
  is_lost?: boolean;
  has_custom_edits?: boolean;
  has_video?: boolean;
  video_file_path?: string;
  needs_followup?: boolean;
  next_followup_at?: string | null;
  next_action?: string | null;
  next_action_due_at?: string | null;
  demo_url?: string;
  template_urls?: { modern: string; premium: string; warm: string };
  wa_msg1?: string;
  wa_msg2?: string;
  ig_dm_invite?: string;
  ig_reply_caption?: string;
  email_subject?: string;
  email_body?: string;
}

export type ChannelKey = "whatsapp" | "email" | "instagram" | "other";
export type QueueFilter = "all" | "sent" | "unsent";

export const QUEUE_FILTERS: { key: QueueFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "sent", label: "Sent" },
  { key: "unsent", label: "Unsent" },
];

export function getOldestBatchId(batches: BatchInfo[]): string | null {
  if (!batches || batches.length === 0) return null;
  const sorted = [...batches].sort((a, b) =>
    a.batch_id.localeCompare(b.batch_id, undefined, { numeric: true, sensitivity: "base" })
  );
  return sorted[0].batch_id;
}

export const postJson = (path: string, payload: Record<string, unknown>) =>
  apiFetch(path, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "Content-Type": "application/json" },
  });
