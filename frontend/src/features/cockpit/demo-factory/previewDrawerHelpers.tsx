"use client";

import React, { useMemo } from "react";
import {
  Smartphone,
  Tablet,
  Laptop,
  Monitor,
  Layers,
  Sparkles,
  Palette,
  Flame,
} from "lucide-react";

export type ThemeMode = "choice" | "modern" | "premium" | "warm";
export type DeviceCategory = "phone" | "tablet" | "laptop" | "pc";
export type InspectorTab = "audit" | "routes" | "mobile";
export type LogFilter = "ALL" | "INFO" | "WARN" | "ERROR";

export interface DevicePreset {
  id: string;
  label: string;
  category: DeviceCategory;
  w: number;
  h: number;
}

export const PRESETS: DevicePreset[] = [
  { id: "iphone-15-pro", label: "iPhone 15 Pro (393×852)", category: "phone", w: 393, h: 852 },
  { id: "galaxy-s22", label: "Samsung Galaxy S22 (360×780)", category: "phone", w: 360, h: 780 },
  { id: "iphone-se", label: "iPhone SE (375×667)", category: "phone", w: 375, h: 667 },
  { id: "ipad-mini", label: 'iPad Mini 8.3" (768×1024)', category: "tablet", w: 768, h: 1024 },
  { id: "ipad-air", label: 'iPad Air 10.9" (820×1180)', category: "tablet", w: 820, h: 1180 },
  { id: "ipad-pro", label: 'iPad Pro 12.9" (1024×1366)', category: "tablet", w: 1024, h: 1366 },
  { id: "macbook-air", label: '13.3" MacBook Air (1280×800)', category: "laptop", w: 1280, h: 800 },
  { id: "laptop-hd", label: '14" Laptop HD+ (1366×768)', category: "laptop", w: 1366, h: 768 },
  { id: "laptop-pro", label: '15.6" Laptop Pro (1440×900)', category: "laptop", w: 1440, h: 900 },
  { id: "desktop-fhd", label: '24" Desktop FHD (1920×1080)', category: "pc", w: 1920, h: 1080 },
];

export const CATEGORIES: { key: DeviceCategory; label: string; Icon: React.ElementType }[] = [
  { key: "phone", label: "Phone", Icon: Smartphone },
  { key: "tablet", label: "Tablet", Icon: Tablet },
  { key: "laptop", label: "Laptop", Icon: Laptop },
  { key: "pc", label: "PC", Icon: Monitor },
];

export const THEMES: { key: ThemeMode; label: string; Icon: React.ElementType; path: string }[] = [
  { key: "choice", label: "Choice Page", Icon: Layers, path: "demo" },
  { key: "modern", label: "Modern", Icon: Sparkles, path: "modern" },
  { key: "premium", label: "Premium", Icon: Palette, path: "premium" },
  { key: "warm", label: "Warm", Icon: Flame, path: "warm" },
];

export const LOG_LEVEL_STYLE: Record<string, string> = {
  INFO: "text-sky-400",
  WARN: "text-amber-400",
  ERROR: "text-rose-400",
  DEBUG: "text-slate-500",
};

export const BASE_URL = "http://localhost:3001";

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic QR-style matrix preview (visual placeholder, not scannable). */
export const QrPreview: React.FC<{ value: string }> = ({ value }) => {
  const size = 21;
  const cells = useMemo(() => {
    const out: boolean[] = [];
    let seed = hashString(value) || 1;
    const finder = (x: number, y: number) => {
      const inBox = (ox: number, oy: number) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
      const check = (ox: number, oy: number) => {
        const dx = x - ox;
        const dy = y - oy;
        const edge = dx === 0 || dx === 6 || dy === 0 || dy === 6;
        const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        return edge || core;
      };
      if (inBox(0, 0)) return check(0, 0);
      if (inBox(size - 7, 0)) return check(size - 7, 0);
      if (inBox(0, size - 7)) return check(0, size - 7);
      return null;
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const f = finder(x, y);
        if (f !== null) {
          out.push(f);
        } else {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          out.push((seed >>> 16) % 2 === 0);
        }
      }
    }
    return out;
  }, [value]);

  return (
    <div className="bg-white p-2 rounded-lg inline-block">
      <div
        className="grid"
        style={{ gridTemplateColumns: `repeat(${size}, 1fr)`, width: 112, height: 112 }}
      >
        {cells.map((on, i) => (
          <div key={i} className={on ? "bg-black" : "bg-white"} />
        ))}
      </div>
    </div>
  );
};

export const stageState = (status: unknown): "done" | "running" | "failed" | "pending" => {
  const s = String(status || "").toUpperCase();
  if (["SUCCESS", "SUCCEEDED", "DONE", "COMPLETED", "COMPLETE", "PASSED", "READY"].includes(s)) return "done";
  if (["RUNNING", "IN_PROGRESS", "ACTIVE", "BUILDING", "SCAFFOLDING", "RECORDING", "DEPLOYING"].includes(s)) return "running";
  if (["FAILED", "ERROR", "CANCELED"].includes(s)) return "failed";
  return "pending";
};

export const statusBadgeClass = (status: string): string => {
  switch (status) {
    case "READY":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "FAILED":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    case "CANCELED":
      return "bg-slate-500/15 text-slate-300 border-slate-500/30";
    case "QUEUED":
      return "bg-slate-500/15 text-slate-300 border-slate-500/30";
    default:
      return "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";
  }
};
