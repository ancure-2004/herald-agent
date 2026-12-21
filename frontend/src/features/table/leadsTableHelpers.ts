const SENT_STAGES = new Set(["contacted", "viewed_demo", "replied", "interested", "booked", "won"]);

/** Derive an outreach-sent timestamp for a lead (best-effort). */
export function deriveOutreachSentAt(lead: any): string | null {
  if (lead.packages?.length) {
    const pkg = lead.packages[lead.packages.length - 1];
    if (pkg?.sent_at) return pkg.sent_at as string;
  }
  const outbound = (lead.messages ?? []).find((m: any) => m.direction === "outbound");
  if (outbound?.created_at) return outbound.created_at as string;
  const stage = (lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (SENT_STAGES.has(stage) && lead.updated_at) return lead.updated_at as string;
  return null;
}

export function isLeadSent(lead: any): boolean {
  if (lead.messages && Array.isArray(lead.messages) && lead.messages.some((m: any) => m.direction === "outbound")) return true;
  if (deriveOutreachSentAt(lead) !== null) return true;
  if (lead.packages && Array.isArray(lead.packages) && lead.packages.some((p: any) => p.sent_at)) return true;
  const stage = (lead.stage_slug ?? lead.stage_rel?.slug ?? lead.stage ?? "").toLowerCase();
  if (SENT_STAGES.has(stage)) return true;
  if (lead.stage_id >= 4 && lead.stage_id <= 7) return true;
  return false;
}

export function isLeadLost(lead: any): boolean {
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

export function isLeadWon(lead: any): boolean {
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
