import React from "react";
import {
  Search,
  Sparkles,
  Layers,
  Sliders,
  Cpu,
  Palette,
  User,
  Zap,
  Building2,
  Stethoscope,
  Settings as SettingsIcon,
} from "lucide-react";

export type SearchFilterType = "all" | "clinics" | "doctors" | "actions" | "settings";

export interface FilterChip {
  id: SearchFilterType;
  label: string;
  icon: React.ElementType;
}

export const FILTER_CHIPS: FilterChip[] = [
  { id: "all", label: "All", icon: Search },
  { id: "clinics", label: "Clinics", icon: Building2 },
  { id: "doctors", label: "Doctors", icon: Stethoscope },
  { id: "actions", label: "Actions", icon: Zap },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

export const DEFAULT_RECENT_SEARCHES = [
  "Dr. Sharma Dental",
  "South Delhi clinics",
  "Quotas & Safety Caps",
  "Run Stock Refill",
];

export interface SettingsSectionIndex {
  id: string;
  tabLabel: string;
  title: string;
  subtitle: string;
  keywords: string[];
  icon: React.ElementType;
}

export interface SelectableItem {
  type: "lead" | "action" | "setting";
  id: string;
  label: string;
  item: {
    id: string | number;
    name?: string;
    title?: string;
    tabLabel?: string;
    run?: () => void;
  };
}

export const SETTINGS_SECTIONS: SettingsSectionIndex[] = [
  {
    id: "blueprint",
    tabLabel: "Hustle & Blueprint",
    title: "Hustle Blueprint & Autonomy",
    subtitle: "Configure target region, package value, and Copilot vs Autopilot mode",
    keywords: ["autonomy", "copilot", "autopilot", "blueprint", "hustle", "delhi ncr", "package value", "pipeline", "deal value"],
    icon: Sparkles,
  },
  {
    id: "waterfall",
    tabLabel: "Discovery Waterfall",
    title: "Discovery Waterfall & Sources",
    subtitle: "Configure 4-tier discovery routing, Google Places, Serper, Brave, and Instagram toggle",
    keywords: ["waterfall", "discovery", "sources", "places", "google places", "maps", "serper", "brave", "instagram", "search query"],
    icon: Layers,
  },
  {
    id: "quotas",
    tabLabel: "Quotas & Safety Caps",
    title: "Quotas, Caps & Safety Invariants",
    subtitle: "Daily outbound limits, WhatsApp/IG/Email caps, batch size, and Dry-Run toggle",
    keywords: ["quotas", "caps", "safety", "limits", "dry run", "dry_run", "batch size", "whatsapp limit", "instagram limit", "email limit", "safety invariant"],
    icon: Sliders,
  },
  {
    id: "mcp",
    tabLabel: "MCP & Integrations",
    title: "MCP Server & Tool Registry",
    subtitle: "AI Model config (Gemini/Groq keys) and Antigravity / Claude Code stdio MCP server",
    keywords: ["mcp", "tools", "gemini", "groq", "ai provider", "api key", "json-rpc", "antigravity", "claude code", "cursor", "stdio"],
    icon: Cpu,
  },
  {
    id: "appearance",
    tabLabel: "Appearance & UI",
    title: "Appearance & UI Preferences",
    subtitle: "Light / Dark / System theme, UI density, animations, and auto-expand consoles",
    keywords: ["appearance", "theme", "dark mode", "light mode", "density", "animations", "motion", "compact"],
    icon: Palette,
  },
  {
    id: "profile",
    tabLabel: "Operator Profile",
    title: "Operator Profile & Identity",
    subtitle: "Operator initials, full name, role credentials, and email/WhatsApp sign-off signature",
    keywords: ["profile", "operator", "signature", "signoff", "initials", "name", "role", "identity"],
    icon: User,
  },
];
