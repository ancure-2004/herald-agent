"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Select } from "@/components/ui/Select";
import { env } from "@/config/env";
import { DemoRun } from "../types";
import { X, ExternalLink, Check, Copy, RotateCw } from "lucide-react";
import {
  ThemeMode,
  DeviceCategory,
  InspectorTab,
  LogFilter,
  DevicePreset,
  PRESETS,
  CATEGORIES,
  THEMES,
  BASE_URL,
} from "./previewDrawerHelpers";
import { PreviewDrawerInspector } from "./PreviewDrawerInspector";

interface MultiDevicePreviewDrawerProps {
  run: DemoRun | null;
  isOpen: boolean;
  onClose: () => void;
  onRetry?: (runId: string) => void;
}

export const MultiDevicePreviewDrawer: React.FC<MultiDevicePreviewDrawerProps> = ({
  run,
  isOpen,
  onClose,
  onRetry,
}) => {
  const [theme, setTheme] = useState<ThemeMode>("modern");
  const [copied, setCopied] = useState<boolean>(false);
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [category, setCategory] = useState<DeviceCategory>("phone");
  const [presetId, setPresetId] = useState<string>(PRESETS[0].id);
  const [viewportW, setViewportW] = useState<number>(PRESETS[0].w);
  const [viewportH, setViewportH] = useState<number>(PRESETS[0].h);
  const [autoFit, setAutoFit] = useState<boolean>(true);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 800, h: 680 });
  const [logFilter, setLogFilter] = useState<LogFilter>("ALL");
  const [logSearch, setLogSearch] = useState<string>("");
  const [tab, setTab] = useState<InspectorTab>("audit");
  const [copiedRoute, setCopiedRoute] = useState<ThemeMode | null>(null);
  const [clinicDetails, setClinicDetails] = useState<{
    doctorName?: string;
    credentials?: string;
    tagline?: string;
    address?: string;
    servicesCount?: number;
  } | null>(null);

  const [upperTab, setUpperTab] = useState<"stages" | "logs">("logs");
  const stageRef = useRef<HTMLDivElement | null>(null);
  const visible = isOpen && !!run;

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, onClose]);

  useEffect(() => {
    if (!visible) return;
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setStageSize({ w: Math.round(r.width), h: Math.round(r.height) });
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setStageSize({ w: Math.round(width), h: Math.round(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [visible]);

  const clinicSlug = run
    ? run.clinic.website || run.clinic.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    : "";

  useEffect(() => {
    if (!isOpen || !clinicSlug) return;
    let cancelled = false;
    fetch(`${env.NEXT_PUBLIC_API_BASE_URL}/api/v1/public/clinic/${clinicSlug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const c = data.clinic || data;
        const doc = c.doctor || data.doctor || {};
        setClinicDetails({
          doctorName: doc.name || c.doctorName || data.doctor_name || undefined,
          credentials: doc.credentials || doc.qualification || c.credentials || undefined,
          tagline: c.tagline || data.tagline || undefined,
          address: c.address?.full || c.address || data.address || undefined,
          servicesCount: Array.isArray(data.services) ? data.services.length : undefined,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, clinicSlug]);

  if (!isOpen || !run) return null;

  const slug =
    run.clinic.website ||
    run.clinic.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const getThemeUrl = (t: ThemeMode): string => {
    const p = run.preview;
    switch (t) {
      case "choice":
        return p?.choiceUrl || `${BASE_URL}/demo/${slug}`;
      case "premium":
        return p?.premiumUrl || `${BASE_URL}/premium/${slug}`;
      case "warm":
        return p?.warmUrl || `${BASE_URL}/warm/${slug}`;
      case "modern":
      default:
        return p?.modernUrl || `${BASE_URL}/modern/${slug}`;
    }
  };

  const currentUrl = getThemeUrl(theme);
  const availW = Math.max(260, stageSize.w - 36);
  const availH = Math.max(260, stageSize.h - 40);
  const scale = autoFit ? Math.min(1, availW / viewportW, availH / viewportH) : 1;
  const frameW = Math.round(viewportW * scale);
  const frameH = Math.round(viewportH * scale);
  const clampDim = (n: number) => Math.min(2560, Math.max(320, Math.round(n) || 320));

  const handleCopy = () => {
    navigator.clipboard.writeText(currentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyRoute = (t: ThemeMode) => {
    navigator.clipboard.writeText(getThemeUrl(t));
    setCopiedRoute(t);
    setTimeout(() => setCopiedRoute(null), 1500);
  };

  const handleRefresh = () => setIframeKey((k) => k + 1);

  const applyPreset = (p: DevicePreset) => {
    setPresetId(p.id);
    setCategory(p.category);
    setViewportW(p.w);
    setViewportH(p.h);
  };

  const handleCategory = (c: DeviceCategory) => {
    const first = PRESETS.find((p) => p.category === c);
    if (first) applyPreset(first);
  };

  const handlePresetSelect = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (p) applyPreset(p);
  };

  const dotColor =
    run.status === "READY"
      ? "bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
      : run.status === "FAILED"
      ? "bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
      : run.status === "CANCELED" || run.status === "QUEUED"
      ? "bg-slate-400"
      : "bg-indigo-400 shadow-[0_0_8px_rgba(99,102,241,0.5)] animate-pulse";

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 top-0 left-0 w-screen h-screen z-[99999] overflow-hidden bg-black/75 backdrop-blur-xs flex justify-end animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[min(96vw,1480px)] h-screen bg-[#0B0D13] border-l border-white/[0.1] shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-14 px-4 bg-[#12151E] border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0 overflow-hidden">
          <div className="min-w-0 flex-1 max-w-[300px] flex items-center gap-2.5">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-bold text-xs text-white">{run.clinic.name}</span>
                <span className="shrink-0 font-mono text-[10px] text-slate-400 bg-white/[0.05] px-1.5 py-0.5 rounded border border-white/[0.08]">
                  {run.templateId}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                <span className="truncate">{currentUrl}</span>
                <button
                  onClick={handleCopy}
                  className="shrink-0 text-slate-500 hover:text-white cursor-pointer"
                  title="Copy URL"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center p-1 rounded-xl bg-[#1A1D27] border border-white/[0.08] text-xs">
            {THEMES.map(({ key, label, Icon }) => (
              <button
                key={key}
                onClick={() => setTheme(key)}
                className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                  theme === key
                    ? "bg-indigo-600 text-white font-semibold shadow-xs"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="shrink-0 flex items-center gap-1.5">
            <button
              onClick={handleRefresh}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Refresh Iframe"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 hover:text-white transition-colors"
              title="Open in New Tab"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 transition-colors ml-1 cursor-pointer"
              title="Close Drawer (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Split body */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 min-w-0 flex flex-col bg-[#08090D]">
            <div className="px-3 py-2 bg-[#10131C] border-b border-white/[0.06] flex items-center justify-between gap-2 flex-wrap text-[11px] font-mono shrink-0">
              <div className="flex items-center p-0.5 rounded-lg bg-[#1A1D27] border border-white/[0.08]">
                {CATEGORIES.map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    onClick={() => handleCategory(key)}
                    className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors cursor-pointer ${
                      category === key ? "bg-[#292C35] text-white font-semibold" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <Select
                value={presetId}
                onChange={(val) => handlePresetSelect(val)}
                options={CATEGORIES.flatMap(({ key, label }) =>
                  PRESETS.filter((p) => p.category === key).map((p) => ({
                    value: p.id,
                    label: `${label}: ${p.label}`,
                  }))
                )}
                className="max-w-[210px]"
                triggerClassName="!py-1 !px-2 !bg-[#1A1D27] !border-white/10 !text-white !text-[11px] !rounded"
              />

              <div className="flex items-center gap-1 text-slate-400">
                <input
                  type="number"
                  min={320}
                  max={2560}
                  value={viewportW}
                  onChange={(e) => setViewportW(clampDim(Number(e.target.value)))}
                  className="w-16 px-1.5 py-0.5 bg-[#1A1D27] border border-white/10 rounded text-white text-center"
                />
                <span>×</span>
                <input
                  type="number"
                  min={320}
                  max={2560}
                  value={viewportH}
                  onChange={(e) => setViewportH(clampDim(Number(e.target.value)))}
                  className="w-16 px-1.5 py-0.5 bg-[#1A1D27] border border-white/10 rounded text-white text-center"
                />
              </div>

              <input
                type="range"
                min={320}
                max={1920}
                value={Math.min(1920, Math.max(320, viewportW))}
                onChange={(e) => setViewportW(Number(e.target.value))}
                className="w-24 accent-indigo-500 cursor-pointer"
              />

              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-slate-300">
                  {`Scale: ${Math.round(scale * 100)}%`}
                </span>
                <button
                  onClick={() => setAutoFit((v) => !v)}
                  className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                    autoFit
                      ? "bg-indigo-600/20 border-indigo-500/40 text-indigo-300"
                      : "bg-white/[0.05] border-white/[0.08] text-slate-300"
                  }`}
                >
                  {autoFit ? "Auto-Fit" : "100%"}
                </button>
              </div>
            </div>

            <div
              ref={stageRef}
              className={`flex-1 min-h-0 relative bg-[radial-gradient(#ffffff12_1px,transparent_1px)] [background-size:20px_20px] ${
                autoFit ? "overflow-hidden" : "overflow-auto"
              }`}
            >
              <div
                className="flex items-center justify-center"
                style={{ minWidth: "100%", minHeight: "100%", width: "max-content", padding: 18 }}
              >
                <div
                  className={`bg-white shadow-2xl overflow-hidden shrink-0 transition-all ${
                    category === "phone" || category === "tablet"
                      ? "rounded-[24px] border-[6px] border-[#1E2230] ring-1 ring-white/10"
                      : "rounded-xl border-2 border-[#252A3A] ring-1 ring-white/10"
                  }`}
                  style={{ width: frameW, height: frameH }}
                >
                  <div style={{ width: frameW, height: frameH, overflow: "hidden", background: "white" }}>
                    <iframe
                      key={iframeKey}
                      src={currentUrl}
                      title={`${run.clinic.name} Live Demo Preview`}
                      sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                      style={{
                        width: `${viewportW}px`,
                        height: `${viewportH}px`,
                        transform: `scale(${scale})`,
                        transformOrigin: "top left",
                        border: 0,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <PreviewDrawerInspector
            run={run}
            slug={slug}
            theme={theme}
            setTheme={setTheme}
            currentUrl={currentUrl}
            getThemeUrl={getThemeUrl}
            copied={copied}
            handleCopy={handleCopy}
            copiedRoute={copiedRoute}
            handleCopyRoute={handleCopyRoute}
            viewportW={viewportW}
            viewportH={viewportH}
            scale={scale}
            upperTab={upperTab}
            setUpperTab={setUpperTab}
            logFilter={logFilter}
            setLogFilter={setLogFilter}
            logSearch={logSearch}
            setLogSearch={setLogSearch}
            tab={tab}
            setTab={setTab}
            clinicDetails={clinicDetails}
            onRetry={onRetry}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};
