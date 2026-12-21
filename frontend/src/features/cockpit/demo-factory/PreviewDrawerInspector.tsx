"use client";

import React from "react";
import { DemoRun, LogLevel } from "../types";
import {
  ExternalLink,
  Check,
  Copy,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Loader2,
  Circle,
  Search,
  AlertTriangle,
  Film,
  ListTree,
  Gauge,
  QrCode,
} from "lucide-react";
import {
  ThemeMode,
  InspectorTab,
  LogFilter,
  THEMES,
  LOG_LEVEL_STYLE,
  QrPreview,
  stageState,
  statusBadgeClass,
} from "./previewDrawerHelpers";

interface PreviewDrawerInspectorProps {
  run: DemoRun;
  slug: string;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  currentUrl: string;
  getThemeUrl: (t: ThemeMode) => string;
  copied: boolean;
  handleCopy: () => void;
  copiedRoute: ThemeMode | null;
  handleCopyRoute: (t: ThemeMode) => void;
  viewportW: number;
  viewportH: number;
  scale: number;
  upperTab: "stages" | "logs";
  setUpperTab: (t: "stages" | "logs") => void;
  logFilter: LogFilter;
  setLogFilter: (f: LogFilter) => void;
  logSearch: string;
  setLogSearch: (s: string) => void;
  tab: InspectorTab;
  setTab: (t: InspectorTab) => void;
  clinicDetails: {
    doctorName?: string;
    credentials?: string;
    tagline?: string;
    address?: string;
    servicesCount?: number;
  } | null;
  onRetry?: (runId: string) => void;
}

export const PreviewDrawerInspector: React.FC<PreviewDrawerInspectorProps> = ({
  run,
  slug,
  theme,
  setTheme,
  currentUrl,
  getThemeUrl,
  copied,
  handleCopy,
  copiedRoute,
  handleCopyRoute,
  viewportW,
  viewportH,
  scale,
  upperTab,
  setUpperTab,
  logFilter,
  setLogFilter,
  logSearch,
  setLogSearch,
  tab,
  setTab,
  clinicDetails,
  onRetry,
}) => {
  const filteredLogs = (run.logs || []).filter((l) => {
    const level = l.level as LogLevel;
    if (logFilter !== "ALL" && level !== logFilter) return false;
    if (logSearch.trim()) {
      return String(l.message).toLowerCase().includes(logSearch.trim().toLowerCase());
    }
    return true;
  });

  const stages = (run.stages || []).slice(0, 5);
  const videoName = run.preview?.videoFilePath || `Clinic-${slug}.mp4`;
  const hasVideo = !!run.preview?.videoFilePath;

  const tabs: { key: InspectorTab; label: string; Icon: React.ElementType }[] = [
    { key: "audit", label: "Clinic Profile", Icon: Gauge },
    { key: "routes", label: "Routes & Themes (4)", Icon: ListTree },
    { key: "mobile", label: "Mobile QR & Video", Icon: QrCode },
  ];

  return (
    <div className="w-[560px] xl:w-[620px] shrink-0 border-l border-white/[0.08] flex flex-col bg-[#0E1017]">
      {/* Upper: build telemetry */}
      <div className="h-[52%] border-b border-white/[0.08] flex flex-col overflow-hidden">
        <div className="px-3 py-2 bg-[#12151E] border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-[10px] font-mono">
            <span className="font-bold text-slate-200 tracking-wider truncate">BUILD TELEMETRY &amp; LOGS</span>
            <span className="text-slate-400 shrink-0">{`#${run.versionTag}`}</span>
            <span className="text-slate-500 shrink-0">{`${((run.totalDurationMs || 0) / 1000).toFixed(1)}s`}</span>
          </div>
        </div>

        <div className="px-3 py-1.5 bg-[#12151E] border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0 font-mono text-[11px]">
          <div className="flex items-center p-0.5 rounded-lg bg-[#1A1D27] border border-white/[0.08]">
            <button
              onClick={() => setUpperTab("stages")}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                upperTab === "stages" ? "bg-[#292C35] text-white font-semibold" : "text-slate-400 hover:text-white"
              }`}
            >
              Pipeline Stages (5)
            </button>
            <button
              onClick={() => setUpperTab("logs")}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                upperTab === "logs" ? "bg-[#292C35] text-white font-semibold" : "text-slate-400 hover:text-white"
              }`}
            >
              {`Live Logs (${filteredLogs.length})`}
            </button>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold ${statusBadgeClass(run.status)}`}>
              {run.status}
            </span>
            {run.status === "FAILED" && onRetry && (
              <button
                onClick={() => onRetry(run.id)}
                className="px-2 py-0.5 rounded border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-mono flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            )}
          </div>
        </div>

        {upperTab === "stages" && (
          <div className="flex-1 min-h-0 bg-[#0B0D13] p-3 overflow-y-auto space-y-2">
            {Array.from({ length: 5 }).map((_, i) => {
              const st = stages[i];
              const state = st ? stageState(st.status) : "pending";
              return (
                <div
                  key={st?.id ?? i}
                  className={`rounded-lg border p-3 font-mono ${
                    state === "failed"
                      ? "border-rose-500/30 bg-rose-500/[0.07]"
                      : state === "done"
                      ? "border-emerald-500/20 bg-emerald-500/[0.05]"
                      : state === "running"
                      ? "border-indigo-500/30 bg-indigo-500/[0.07]"
                      : "border-white/[0.06] bg-white/[0.02]"
                  }`}
                  title={st?.errorMessage || st?.name}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {state === "done" && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                      {state === "running" && <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />}
                      {state === "failed" && <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
                      {state === "pending" && <Circle className="w-4 h-4 text-slate-600 shrink-0" />}
                      <span className="text-[11px] text-slate-500">{`Step ${String(i + 1).padStart(2, "0")}`}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {st && st.durationMs != null ? `${(st.durationMs / 1000).toFixed(2)}s` : String(st?.status ?? "—")}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[13px] font-semibold text-slate-100 break-words">{st?.name ?? "—"}</div>
                  {st?.errorMessage && (
                    <div className="mt-1 text-[11px] text-rose-300 break-words">{st.errorMessage}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {upperTab === "logs" && (
          <>
            <div className="px-3 py-1.5 border-b border-white/[0.06] flex items-center gap-2 shrink-0 bg-[#0E1017]">
              <div className="flex items-center gap-1">
                {(["ALL", "INFO", "WARN", "ERROR"] as LogFilter[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setLogFilter(f)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors cursor-pointer ${
                      logFilter === f
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 min-w-0">
                <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search logs"
                  className="w-full pl-6 pr-2 py-0.5 bg-[#1A1D27] border border-white/10 rounded text-[11px] text-white font-mono placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50"
                />
              </div>
            </div>

            <div className="flex-1 bg-[#07080C] p-3 font-mono text-[11px] overflow-y-auto space-y-1">
              {run.error && (
                <div className="mb-2 rounded-md border border-rose-500/30 bg-rose-500/[0.08] p-2 text-rose-300">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{`Build failed at ${run.error.stage}`}</span>
                  </div>
                  <div className="mt-1 break-words">{run.error.message}</div>
                  {run.error.codeFrame && (
                    <pre className="mt-1.5 p-1.5 rounded bg-black/40 text-rose-200/80 overflow-x-auto whitespace-pre text-[10px]">
                      {run.error.codeFrame}
                    </pre>
                  )}
                </div>
              )}
              {filteredLogs.length === 0 ? (
                <div className="text-slate-600">No log entries match.</div>
              ) : (
                filteredLogs.map((l) => (
                  <div key={l.id} className="flex gap-2 leading-relaxed">
                    <span className="text-slate-600 shrink-0">{String(l.timestamp)}</span>
                    <span className={`shrink-0 w-10 ${LOG_LEVEL_STYLE[l.level] || "text-slate-400"}`}>{l.level}</span>
                    <span className="text-slate-300 break-words min-w-0">
                      {l.message}
                      {l.deltaMs != null && <span className="text-slate-600">{` +${l.deltaMs}ms`}</span>}
                    </span>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* Lower: devtools */}
      <div className="h-[48%] flex flex-col overflow-hidden bg-[#0B0D13]">
        <div className="px-3 pt-2 bg-[#141721] border-b border-white/[0.08] flex items-center gap-1 text-[11px] font-mono shrink-0">
          {tabs.map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-2.5 py-1.5 rounded-t-md flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                tab === key
                  ? "text-white border-indigo-500 bg-white/[0.04]"
                  : "text-slate-400 border-transparent hover:text-white"
              }`}
            >
              <Icon className="w-3 h-3" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {tab === "audit" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/[0.08] bg-[#121622] p-3 space-y-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{run.clinic.name}</div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {clinicDetails?.doctorName
                      ? `${clinicDetails.doctorName}${clinicDetails.credentials ? ` • ${clinicDetails.credentials}` : ""}`
                      : `${run.clinic.city}, ${run.clinic.state}`}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {clinicDetails?.address || `${run.clinic.city}, ${run.clinic.state}`}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2 py-0.5 rounded border border-indigo-500/30 bg-indigo-500/15 text-indigo-300 text-[10px] font-mono">
                    {`Lead Score: ${run.clinic.leadScore ?? "—"}/100`}
                  </span>
                  <span className="px-2 py-0.5 rounded border border-slate-500/30 bg-slate-500/15 text-slate-300 text-[10px] font-mono">
                    {`Theme: ${run.templateId}`}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
                      hasVideo
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                        : "border-amber-500/30 bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {`Video: ${hasVideo ? "MP4 Ready" : "Pending"}`}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ["Phone", run.clinic.phone || "—"],
                  ["Location", `${run.clinic.city}, ${run.clinic.state}`],
                  ["Clinic Slug", slug],
                  ["Active Screen", `${viewportW}×${viewportH} (${Math.round(scale * 100)}%)`],
                  ["Doctor", clinicDetails?.doctorName || "Synthesized in Payload"],
                  [
                    "Services",
                    clinicDetails?.servicesCount ? `${clinicDetails.servicesCount} Treatments` : "Standard Dental Suite",
                  ],
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 font-mono">
                    <div className="text-[9px] text-slate-500 uppercase">{k}</div>
                    <div className="text-[11px] text-slate-200 truncate mt-0.5">{v}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "routes" && (
            <div className="space-y-2">
              {THEMES.map(({ key, label, Icon }) => {
                const url = getThemeUrl(key);
                const active = theme === key;
                return (
                  <div
                    key={key}
                    className={`rounded-lg border px-3 py-2 flex items-center gap-2 ${
                      active ? "border-indigo-500/40 bg-indigo-500/[0.07]" : "border-white/[0.06] bg-white/[0.02]"
                    }`}
                  >
                    <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-white">{label}</div>
                      <div className="text-[10px] font-mono text-slate-500 truncate">{url}</div>
                    </div>
                    <button
                      onClick={() => setTheme(key)}
                      className={`px-2 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        active ? "bg-indigo-600 text-white" : "bg-white/[0.05] text-slate-300 hover:text-white"
                      }`}
                    >
                      {active ? "Previewing" : "Preview"}
                    </button>
                    <button
                      onClick={() => handleCopyRoute(key)}
                      className="p-1 rounded bg-white/[0.05] text-slate-400 hover:text-white cursor-pointer"
                      title="Copy URL"
                    >
                      {copiedRoute === key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 rounded bg-white/[0.05] text-slate-400 hover:text-white"
                      title="Open in New Tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "mobile" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 flex items-center gap-2">
                <Film className="w-4 h-4 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500 font-mono">Canonical walkthrough file</div>
                  <div className="text-[11px] text-slate-200 font-mono truncate">{videoName}</div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <QrPreview value={currentUrl} />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="text-[10px] text-slate-500 font-mono">Scan on phone to test</div>
                  <div className="text-[11px] text-slate-300 font-mono break-all">{currentUrl}</div>
                  <button
                    onClick={handleCopy}
                    className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-mono flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? "Copied" : "Copy URL"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
