"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DiscoveryLead } from "../types";
import { VerificationBadge } from "./VerificationBadge";
import { DiscoveryLeadDrawerBody } from "./DiscoveryLeadDrawerBody";
import { X, Phone, Globe, ExternalLink } from "lucide-react";

interface DiscoveryLeadDrawerProps {
  lead: DiscoveryLead | null;
  onClose: () => void;
}

export const DiscoveryLeadDrawer: React.FC<DiscoveryLeadDrawerProps> = ({
  lead,
  onClose,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!lead) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lead, onClose]);

  if (!lead || !mounted || typeof document === "undefined") return null;

  const handleCopy = (value: string, field: string) => {
    navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const formatTimestamp = (iso?: string) => {
    if (!iso) return "-";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const rawPhone = lead.phone || "";
  const phoneDigits = rawPhone.replace(/[^0-9]/g, "");

  // Real email check: ignore synthetic/fallback emails like *@wa.me or contact@clinic.in
  const hasRealEmail =
    Boolean(lead.contactEmail) &&
    !lead.contactEmail.includes("@wa.me") &&
    !lead.contactEmail.endsWith("@clinic.in");

  // Real MX host check: ignore placeholder smtp.clinic.in
  const hasRealMxHost =
    Boolean(lead.verification.mxHost) &&
    lead.verification.mxHost !== "smtp.clinic.in";

  const doctorFormatted = lead.contactName
    ? /^dr\.?\s+/i.test(lead.contactName)
      ? lead.contactName
      : `Dr. ${lead.contactName}`
    : "Doctor In-Charge";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="discovery-drawer-title"
      onClick={onClose}
      className="fixed inset-0 top-0 left-0 w-screen h-screen z-50 bg-black/40 backdrop-blur-xs flex justify-end animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="my-2 mr-2 h-[calc(100vh-16px)] w-full max-w-[480px] sm:w-[480px] rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/[0.08] shadow-2xl overflow-hidden flex flex-col z-50 animate-in slide-in-from-right duration-300"
      >
        {/* 1. COMPACT HEADER */}
        <div className="px-5 pt-5 pb-4 border-b border-slate-100 dark:border-white/[0.06] shrink-0">
          {/* Row 1: Status Dot + Clinic Name + Close Button */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <h2
                id="discovery-drawer-title"
                className="text-base font-bold text-zinc-900 dark:text-white truncate"
                title={lead.companyName}
              >
                {lead.companyName}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-zinc-900 dark:hover:text-white rounded-lg p-1 transition-colors cursor-pointer shrink-0"
              title="Close drawer (Esc)"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Row 2: Doctor & Locality + Fit Score & Verification Inline */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-xs text-slate-500 dark:text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span className="font-semibold text-slate-700 dark:text-zinc-200 truncate">
                {doctorFormatted}
              </span>
              <span>•</span>
              <span className="text-[11px]">{lead.contactTitle || "Clinical Director"}</span>
              <span>•</span>
              <span className="truncate">{lead.location || "Delhi NCR"}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="bg-slate-100 dark:bg-[#27272A] text-zinc-800 dark:text-zinc-200 border border-slate-200/80 dark:border-[#3F3F46] rounded-md px-1.5 py-0.5 text-[11px] font-medium font-mono">
                Fit {lead.verification.confidenceScore || 0}%
              </span>
              <VerificationBadge
                status={lead.verification.status}
                details={lead.verification}
                lead={lead}
                placement="bottom"
              />
            </div>
          </div>

          {/* Row 3: Action Buttons / Quick Link Bar */}
          <div className="grid grid-cols-2 gap-2.5 mt-3">
            {phoneDigits ? (
              <a
                href={`https://wa.me/${phoneDigits}?text=Hi%20${encodeURIComponent(doctorFormatted)},`}
                target="_blank"
                rel="noreferrer"
                className="bg-slate-100 hover:bg-zinc-900 hover:text-white dark:bg-[#27272A] dark:hover:bg-zinc-100 dark:hover:text-zinc-900 text-zinc-800 dark:text-zinc-200 border border-slate-200/80 dark:border-[#3F3F46] rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Phone className="w-3 h-3 fill-current shrink-0" />
                <span className="truncate">{lead.phone}</span>
              </a>
            ) : (
              <div className="bg-slate-50 dark:bg-[#27272A]/60 border border-slate-200/60 dark:border-[#3F3F46]/60 text-slate-400 text-xs rounded-xl px-3 py-1.5 flex items-center justify-center italic">
                No phone registered
              </div>
            )}

            {lead.companyWebsite && lead.companyWebsite !== "#" ? (
              <a
                href={lead.companyWebsite}
                target="_blank"
                rel="noreferrer"
                className="bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-slate-800 border border-slate-200/90 dark:border-[#3F3F46] rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center justify-center gap-1.5 transition-colors truncate"
              >
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">Visit Website</span>
                <ExternalLink className="w-3 h-3 shrink-0 text-slate-400" />
              </a>
            ) : (
              <div className="bg-slate-50 dark:bg-[#27272A]/60 border border-slate-200/60 dark:border-[#3F3F46]/60 text-slate-400 text-xs rounded-xl px-3 py-1.5 flex items-center justify-center italic">
                No existing site
              </div>
            )}
          </div>
        </div>

        {/* SCROLLABLE BODY */}
        <DiscoveryLeadDrawerBody
          lead={lead}
          doctorFormatted={doctorFormatted}
          hasRealEmail={hasRealEmail}
          hasRealMxHost={hasRealMxHost}
          copiedField={copiedField}
          onCopy={handleCopy}
          formatTimestamp={formatTimestamp}
        />

        {/* 5. CLEAN ACTION FOOTER */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-[#27272A]/80 bg-white dark:bg-[#18181B] grid grid-cols-2 gap-2.5 shrink-0">
          {phoneDigits ? (
            <a
              href={`https://wa.me/${phoneDigits}?text=Hi%20${encodeURIComponent(doctorFormatted)},`}
              target="_blank"
              rel="noreferrer"
              className="bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 rounded-xl py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>WhatsApp Doctor</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="bg-slate-100 dark:bg-[#27272A]/60 text-slate-400 border border-slate-200/60 dark:border-[#3F3F46]/60 rounded-xl py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-not-allowed"
            >
              <Phone className="w-4 h-4" />
              <span>No Phone</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="bg-slate-100 hover:bg-slate-200 dark:bg-[#27272A] dark:hover:bg-slate-700 text-zinc-900 dark:text-zinc-100 border border-slate-200/80 dark:border-[#3F3F46] rounded-xl py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <span>Close</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
