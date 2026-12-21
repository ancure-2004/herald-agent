import type { Lead } from "@/types";

export type TableLead = Lead & {
  packages?: Array<{ sent_at?: string | null }> | null;
  stage_rel?: { slug?: string | null; is_lost?: boolean; is_won?: boolean } | null;
  stage?: string | null;
  stage_slug?: string | null;
  stage_id?: number;
  is_lost?: boolean;
  is_won?: boolean;
  is_archived?: boolean;
  status?: string | null;
  do_not_contact?: boolean;
  updated_at?: string | null;
};

const SENT_STAGES = new Set(["contacted", "viewed_demo", "replied", "interested", "booked", "won"]);

/** Derive an outreach-sent timestamp for a lead (best-effort). */
export function deriveOutreachSentAt(lead: TableLead): string | null {
  if (lead.packages?.length) {
    const pkg = lead.packages[lead.packages.length - 1];
    if (pkg?.sent_at) return pkg.sent_at;
  }
  const outbound = (lead.messages ?? []).find((m) => m.direction === "outbound");
  if (outbound?.created_at) return outbound.created_at;
  const stage = (lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (SENT_STAGES.has(stage) && lead.updated_at) return lead.updated_at;
  return null;
}

export function isLeadSent(lead: TableLead): boolean {
  if (lead.messages && Array.isArray(lead.messages) && lead.messages.some((m) => m.direction === "outbound")) return true;
  if (deriveOutreachSentAt(lead) !== null) return true;
  if (lead.packages && Array.isArray(lead.packages) && lead.packages.some((p) => p.sent_at)) return true;
  const stage = (lead.stage_slug ?? lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (SENT_STAGES.has(stage)) return true;
  if ((lead.stage_id ?? 0) >= 4 && (lead.stage_id ?? 0) <= 7) return true;
  return false;
}

export function isLeadLost(lead: TableLead | null | undefined): boolean {
  if (!lead) return false;
  if (lead.is_lost) return true;
  const status = (lead.status || "").toUpperCase();
  if (status === "CLOSED_LOST" || status === "LOST") return true;
  const stage = (lead.stage_slug ?? lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (stage === "lost" || stage === "closed_lost" || stage === "archived" || stage === "dnc" || stage.includes("lost")) return true;
  if (lead.stage_rel?.is_lost) return true;
  if (lead.stage_id === 8) return true;
  if (Boolean(lead.do_not_contact)) return true;
  if (Boolean(lead.is_archived)) return true;
  return false;
}

export function isLeadWon(lead: TableLead | null | undefined): boolean {
  if (!lead) return false;
  if (lead.is_won) return true;
  const status = (lead.status || "").toUpperCase();
  if (status === "WON" || status === "CLOSED_WON") return true;
  const stage = (lead.stage_slug ?? lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (stage === "won" || stage === "closed_won" || stage === "client" || stage.includes("won")) return true;
  if (lead.stage_rel?.is_won) return true;
  if (lead.stage_id === 7) return true;
  return false;
}

export function formatDoctorName(name?: string | null): string {
  if (!name || !name.trim()) return "Doctor";
  const trimmed = name.trim();
  if (/^dr\.?\s+/i.test(trimmed)) {
    return trimmed;
  }
  return `Dr. ${trimmed}`;
}

export function formatMonth(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    return d.toLocaleString("en-US", { month: "short", year: "numeric" });
  } catch {
    return isoDate.slice(0, 7);
  }
}

export function formatDate(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    return d.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return isoDate.slice(0, 10);
  }
}
