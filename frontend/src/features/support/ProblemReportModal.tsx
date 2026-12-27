"use client";

import React, { useMemo, useState } from "react";
import { Bug, Check, ChevronDown, Copy, ExternalLink } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export const GITHUB_ISSUES_URL = "https://github.com/ancure-2004/herald-agent/issues/new";
const HERALD_VERSION = "2.0.0";

export interface ProblemDiagnostics {
  version: string;
  route: string;
  userAgent: string;
  lastFailedApiEndpoint?: string;
  lastFailedApiStatus?: number;
  lastUiError?: string;
}

export interface ProblemReportInput {
  whatHappened: string;
  stepsToReproduce?: string;
  diagnostics: ProblemDiagnostics;
}

export function sanitizeReportText(input: string): string {
  return input
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/\bsk-[A-Za-z0-9_-]+/g, "[REDACTED]")
    .replace(
      /\b([A-Z][A-Z0-9_]*(?:TOKEN|KEY|SECRET|PASSWORD|CREDENTIAL)[A-Z0-9_]*)\s*=\s*("[^"]*"|'[^']*'|\S+)/gi,
      "$1=[REDACTED]"
    )
    .replace(
      /([?&](?:api_?key|access_?token|auth_?token|token|secret|password|key)=)([^&#\s]+)/gi,
      "$1[REDACTED]"
    );
}

export function sanitizeDiagnostics(diag: ProblemDiagnostics): ProblemDiagnostics {
  return {
    version: sanitizeReportText(diag.version),
    route: sanitizeReportText(diag.route),
    userAgent: sanitizeReportText(diag.userAgent),
    lastFailedApiEndpoint: diag.lastFailedApiEndpoint
      ? sanitizeReportText(diag.lastFailedApiEndpoint)
      : undefined,
    lastFailedApiStatus: diag.lastFailedApiStatus,
    lastUiError: diag.lastUiError ? sanitizeReportText(diag.lastUiError) : undefined,
  };
}

export function buildProblemReportMarkdown(input: ProblemReportInput): string {
  const whatHappened = sanitizeReportText(input.whatHappened.trim());
  const steps = input.stepsToReproduce ? sanitizeReportText(input.stepsToReproduce.trim()) : "";
  const diag = sanitizeDiagnostics(input.diagnostics);

  const diagLines = [
    `- **Herald version:** ${diag.version}`,
    `- **Route:** ${diag.route}`,
    `- **OS/Browser:** ${diag.userAgent}`,
  ];

  if (diag.lastFailedApiEndpoint) {
    const status = diag.lastFailedApiStatus ? ` (HTTP ${diag.lastFailedApiStatus})` : "";
    diagLines.push(`- **Last failed API:** ${diag.lastFailedApiEndpoint}${status}`);
  }
  if (diag.lastUiError) {
    diagLines.push(`- **Last UI error:** ${diag.lastUiError}`);
  }

  const sections = ["## What happened", whatHappened];
  if (steps) {
    sections.push("", "## Steps to reproduce", steps);
  }
  sections.push("", "## Diagnostics", diagLines.join("\n"));

  return sections.join("\n");
}

export function buildGitHubIssueUrl(input: ProblemReportInput): string {
  const summary = sanitizeReportText(input.whatHappened.trim().split("\n")[0] || "Bug report");
  const title = `Bug: ${summary.slice(0, 72)}`;
  const body = buildProblemReportMarkdown(input);
  const params = new URLSearchParams({ title, body });
  return `${GITHUB_ISSUES_URL}?${params.toString()}`;
}

function captureClientDiagnostics(): ProblemDiagnostics {
  if (typeof window === "undefined") {
    return {
      version: HERALD_VERSION,
      route: "/",
      userAgent: "unknown",
    };
  }

  const win = window as unknown as {
    __heraldLastFailedApi?: { endpoint?: string; status?: number };
    __heraldLastUiError?: string;
  };

  return sanitizeDiagnostics({
    version: HERALD_VERSION,
    route: `${window.location.pathname}${window.location.search}`,
    userAgent: navigator.userAgent || "unknown",
    lastFailedApiEndpoint: win.__heraldLastFailedApi?.endpoint,
    lastFailedApiStatus: win.__heraldLastFailedApi?.status,
    lastUiError: win.__heraldLastUiError,
  });
}

export function ProblemReportModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [whatHappened, setWhatHappened] = useState("");
  const [stepsToReproduce, setStepsToReproduce] = useState("");
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const diagnostics = useMemo(
    () => (isOpen ? captureClientDiagnostics() : { version: HERALD_VERSION, route: "/", userAgent: "" }),
    [isOpen]
  );

  const reportInput = useMemo<ProblemReportInput>(
    () => ({
      whatHappened: whatHappened || "Describe what happened",
      stepsToReproduce,
      diagnostics,
    }),
    [whatHappened, stepsToReproduce, diagnostics]
  );

  const previewMarkdown = useMemo(() => buildProblemReportMarkdown(reportInput), [reportInput]);

  const handleOpenGitHubIssue = () => {
    if (!whatHappened.trim()) {
      setError("Please describe what happened before opening an issue.");
      return;
    }
    setError("");
    const url = buildGitHubIssueUrl({
      whatHappened,
      stepsToReproduce,
      diagnostics,
    });
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopyReport = async () => {
    if (!whatHappened.trim()) {
      setError("Please describe what happened before copying the report.");
      return;
    }
    setError("");
    const markdown = buildProblemReportMarkdown({
      whatHappened,
      stepsToReproduce,
      diagnostics,
    });
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not access clipboard. You can copy from the diagnostics preview.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
            <Bug className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Report a problem
            </div>
            <div className="text-[11px] font-normal text-slate-500 dark:text-zinc-400">
              Secrets and tokens are automatically redacted before export.
            </div>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor="problem-report-what-happened"
            className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
          >
            What happened? <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="problem-report-what-happened"
            value={whatHappened}
            onChange={(e) => {
              setWhatHappened(e.target.value);
              if (error) setError("");
            }}
            rows={4}
            required
            placeholder="Describe what went wrong..."
            className="w-full rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/80 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>

        <div>
          <label
            htmlFor="problem-report-steps"
            className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
          >
            Steps to reproduce <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <textarea
            id="problem-report-steps"
            value={stepsToReproduce}
            onChange={(e) => setStepsToReproduce(e.target.value)}
            rows={3}
            placeholder={"1. Go to...\n2. Click...\n3. See error"}
            className="w-full rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/80 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-700/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDiagnostics((prev) => !prev)}
            aria-expanded={showDiagnostics}
            className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-slate-50 dark:bg-zinc-800/60 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <span>Sanitized diagnostics preview</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                showDiagnostics ? "rotate-180" : ""
              }`}
            />
          </button>
          {showDiagnostics && (
            <pre className="p-3 text-[11px] font-mono text-slate-600 dark:text-zinc-300 bg-white dark:bg-zinc-950/60 overflow-x-auto whitespace-pre-wrap break-words border-t border-slate-200 dark:border-zinc-700/70">
              {previewMarkdown}
            </pre>
          )}
        </div>

        {error && (
          <p className="text-xs text-rose-500 font-medium" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy report</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenGitHubIssue}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open GitHub Issue</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
