"use client";

import React from "react";
import { DiscoveryLead } from "../types";
import { VerificationBadge } from "./VerificationBadge";
import {
  Phone,
  Mail,
  Globe,
  MapPin,
  ShieldCheck,
  Sparkles,
  Clock,
  Copy,
  Check,
  ExternalLink,
  Layers,
  Building2,
  Calendar,
} from "lucide-react";

interface DiscoveryLeadDrawerBodyProps {
  lead: DiscoveryLead;
  doctorFormatted: string;
  hasRealEmail: boolean;
  hasRealMxHost: boolean;
  copiedField: string | null;
  onCopy: (value: string, field: string) => void;
  formatTimestamp: (iso?: string) => string;
}

export const DiscoveryLeadDrawerBody: React.FC<DiscoveryLeadDrawerBodyProps> = ({
  lead,
  doctorFormatted,
  hasRealEmail,
  hasRealMxHost,
  copiedField,
  onCopy,
  formatTimestamp,
}) => {
  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
      {/* Executive Strategy & Discovery Summary Callout Box */}
      <div className="bg-slate-50/90 dark:bg-[#18181B]/60 border border-slate-200/80 dark:border-[#27272A] rounded-xl p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white min-w-0 truncate">
            <Sparkles className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300 shrink-0" />
            <span className="truncate">Discovery Assessment</span>
          </div>
          <span className="text-[11px] text-slate-400 font-mono shrink-0">
            {formatTimestamp(lead.createdAt)}
          </span>
        </div>
        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed break-words font-sans">
          {lead.companyWebsite && lead.companyWebsite !== "#"
            ? `Clinic discovered via ${lead.enrichment.provider || "automated pipeline"} with an active web domain (${lead.companyDomain}). Evaluated for modern redesign and mobile responsiveness.`
            : `Clinic discovered via ${lead.enrichment.provider || "automated pipeline"} with no active website detected. Prime high-intent candidate for 3 bespoke website previews and direct WhatsApp outreach.`}
        </p>
      </div>

      {/* Card 1: Contact & Links */}
      <div className="bg-white dark:bg-[#18181B]/40 border border-slate-200/80 dark:border-[#27272A] rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5" />
            <span>Contact &amp; Links</span>
          </span>
          <span className="text-[10px] text-slate-400 font-mono">Direct Channels</span>
        </div>

        <div className="rounded-lg border border-slate-100 dark:border-white/[0.06] divide-y divide-slate-100 dark:divide-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02]">
          {/* Doctor */}
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-zinc-400">Doctor In-Charge</span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {doctorFormatted}
            </span>
          </div>

          {/* Phone */}
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Phone className="w-3 h-3 text-slate-400" /> Phone
            </span>
            <div className="flex items-center gap-1.5 font-mono text-zinc-900 dark:text-zinc-100">
              <span>{lead.phone || "-"}</span>
              {lead.phone && (
                <button
                  type="button"
                  onClick={() => onCopy(lead.phone!, "phone")}
                  className="p-1 rounded hover:bg-slate-200/60 dark:hover:bg-white/[0.08] text-slate-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer transition-colors"
                  title="Copy phone"
                >
                  {copiedField === "phone" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Email */}
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Mail className="w-3 h-3 text-slate-400" /> Email
            </span>
            {hasRealEmail ? (
              <div className="flex items-center gap-1.5 font-mono text-zinc-900 dark:text-zinc-100 truncate">
                <span className="truncate max-w-[220px]">{lead.contactEmail}</span>
                <button
                  type="button"
                  onClick={() => onCopy(lead.contactEmail, "email")}
                  className="p-1 rounded hover:bg-slate-200/60 dark:hover:bg-white/[0.08] text-slate-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer transition-colors"
                  title="Copy email"
                >
                  {copiedField === "email" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ) : (
              <span className="text-slate-400 italic">Not available</span>
            )}
          </div>

          {/* Website */}
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" /> Website
            </span>
            {lead.companyWebsite && lead.companyWebsite !== "#" ? (
              <a
                href={lead.companyWebsite}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-mono truncate max-w-[220px]"
              >
                <span className="truncate">{lead.companyWebsite}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            ) : (
              <span className="text-slate-400 italic">No website found</span>
            )}
          </div>
        </div>
      </div>

      {/* Card 2: Discovery Source & Location */}
      <div className="bg-white dark:bg-[#18181B]/40 border border-slate-200/80 dark:border-[#27272A] rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" />
            <span>Discovery Source &amp; Location</span>
          </span>
          <span className="text-[10px] text-slate-400 font-mono">Geo &amp; Pipeline</span>
        </div>

        <div className="rounded-lg border border-slate-100 dark:border-white/[0.06] divide-y divide-slate-100 dark:divide-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02]">
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400">Locality &amp; City</span>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">{lead.location}</span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400">Source Provider</span>
            <span className="font-mono text-zinc-800 dark:text-zinc-200">{lead.enrichment.provider}</span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400">Industry Sector</span>
            <span className="text-zinc-800 dark:text-zinc-200">{lead.industry || "Dental Healthcare"}</span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400">Enrichment State</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/50 text-[10px] font-mono uppercase">
              {lead.enrichment.state}
            </span>
          </div>
        </div>
      </div>

      {/* Card 3: Website Verification & Signals */}
      <div className="bg-white dark:bg-[#18181B]/40 border border-slate-200/80 dark:border-[#27272A] rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Website Verification &amp; Signals</span>
          </span>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
            {lead.demoReady ? "Demo Ready" : "Staged"}
          </span>
        </div>

        <div className="rounded-lg border border-slate-100 dark:border-white/[0.06] divide-y divide-slate-100 dark:divide-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02]">
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400">Verification Status</span>
            <VerificationBadge
              status={lead.verification.status}
              details={lead.verification}
              lead={lead}
              placement="bottom"
            />
          </div>
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400">Confidence / Fit</span>
            <span className="bg-white dark:bg-[#27272A] border border-slate-200/80 dark:border-[#3F3F46] text-zinc-800 dark:text-zinc-200 text-[11px] px-2 py-0.5 rounded font-mono font-medium">
              {lead.verification.confidenceScore}%
            </span>
          </div>
          {hasRealMxHost && (
            <div className="px-3 py-2 flex items-center justify-between">
              <span className="text-slate-500 dark:text-zinc-400">MX Host</span>
              <span className="font-mono text-zinc-800 dark:text-zinc-200 truncate max-w-[200px]">
                {lead.verification.mxHost}
              </span>
            </div>
          )}
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400">Detected Stack</span>
            <div className="flex flex-wrap gap-1 justify-end">
              {(lead.enrichment.techStack || []).length > 0 ? (
                lead.enrichment.techStack!.map((tech) => (
                  <span
                    key={tech}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/40 text-[10px] font-medium"
                  >
                    <Layers className="w-2.5 h-2.5" />
                    {tech}
                  </span>
                ))
              ) : (
                <span className="text-slate-400 italic">None</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Card 4: Discovered Details & Timestamps */}
      <div className="bg-white dark:bg-[#18181B]/40 border border-slate-200/80 dark:border-[#27272A] rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" />
            <span>Discovered Details</span>
          </span>
          <span className="text-[10px] text-slate-400 font-mono">Metadata</span>
        </div>

        <div className="rounded-lg border border-slate-100 dark:border-white/[0.06] divide-y divide-slate-100 dark:divide-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02]">
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-slate-400" /> Discovered
            </span>
            <span className="font-mono text-zinc-800 dark:text-zinc-200">
              {formatTimestamp(lead.createdAt)}
            </span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-slate-400" /> Verified
            </span>
            <span className="font-mono text-zinc-800 dark:text-zinc-200">
              {formatTimestamp(lead.verification.verifiedAt)}
            </span>
          </div>
          {lead.tags && lead.tags.length > 0 && (
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-zinc-400">Tags</span>
              <div className="flex flex-wrap gap-1 justify-end">
                {lead.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.08] text-[10px] font-mono"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
