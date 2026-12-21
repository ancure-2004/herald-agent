import { DiscoveryLead } from "../types";

export const DELHI_NCR_PRESETS = [
  "Delhi NCR (All Zones)",
  "Hauz Khas (South Delhi)",
  "Greater Kailash (South Delhi)",
  "South Extension (South Delhi)",
  "Saket (South Delhi)",
  "Lajpat Nagar (South Delhi)",
  "Defence Colony (South Delhi)",
  "Green Park (South Delhi)",
  "Vasant Kunj (South Delhi)",
  "Connaught Place (Central Delhi)",
  "Karol Bagh (Central Delhi)",
  "Dwarka (West Delhi)",
  "Rajouri Garden (West Delhi)",
  "Punjabi Bagh (West Delhi)",
  "Janakpuri (West Delhi)",
  "Rohini (North Delhi)",
  "Pitampura (North West Delhi)",
  "Preet Vihar (East Delhi)",
  "Mayur Vihar (East Delhi)",
  "Noida Sector 18 (Noida)",
  "Noida Sector 62 (Noida)",
  "Noida Sector 104 (Noida)",
  "Gurgaon Sector 29 (Gurugram)",
  "DLF Cyber City (Gurugram)",
  "Golf Course Road (Gurugram)",
  "Indirapuram (Ghaziabad)",
  "Vaishali (Ghaziabad)",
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

export function mapLeadToDiscoveryLead(lead: Record<string, unknown>): DiscoveryLead {
  const facts = Array.isArray(lead.facts) ? (lead.facts as Array<Record<string, unknown>>) : [];
  const websiteFact = facts.find((f) => f.field === "website_check" || f.field === "website");
  const isNoSite = websiteFact ? websiteFact.value === "no_website" : true;
  const packages = Array.isArray(lead.packages) ? lead.packages : [];
  const hasPackages = packages.length > 0;
  const fitScore = typeof lead.fit_score === "number" ? lead.fit_score : 90;
  const customFields = (lead.custom_fields && typeof lead.custom_fields === "object"
    ? lead.custom_fields
    : {}) as Record<string, unknown>;
  const primaryPhone = lead.primary_phone ? String(lead.primary_phone) : "";
  const updatedAt = lead.updated_at ? String(lead.updated_at) : undefined;
  const createdAt = lead.created_at ? String(lead.created_at) : new Date().toISOString();

  return {
    id: String(lead.id),
    companyName: String(lead.name || "Unnamed Dental Clinic"),
    companyWebsite: String(customFields.website || "#"),
    companyDomain: String(lead.slug || "no-website.clinic"),
    contactName: String(lead.doctor_name || "Doctor In-Charge"),
    contactTitle: "Clinical Director",
    contactEmail: String(lead.email || (primaryPhone ? `${primaryPhone}@wa.me` : "contact@clinic.in")),
    phone: primaryPhone || undefined,
    verification: {
      status: isNoSite ? "deliverable" : "risky",
      confidenceScore: fitScore,
      smtpCheck: "passed",
      mxRecordValid: true,
      mxHost: "smtp.clinic.in",
      isCatchAll: false,
      isDisposable: false,
      isRoleAccount: false,
      isFreeProvider: false,
      verifiedAt: updatedAt || createdAt,
      provider: "CustomSMTP",
    },
    enrichment: {
      state: "success",
      provider: "GooglePlaces",
      lastUpdated: updatedAt || new Date().toISOString(),
      techStack: hasPackages ? ["Next.js Multi-Theme", "Playwright Video"] : ["No Website Detected"],
      decisionMakerTitle: "Head Dentist",
    },
    industry: "Dental Healthcare",
    location: `${String(lead.locality || "Delhi NCR")}, ${String(lead.city || "Delhi")}`,
    tags: [
      String(lead.preferred_channel || "whatsapp").toUpperCase(),
      fitScore >= 80 ? "High Fit" : "Standard Fit",
      String(lead.status || "STAGED"),
    ],
    demoReady: hasPackages || lead.status === "STAGED",
    createdAt,
  };
}
