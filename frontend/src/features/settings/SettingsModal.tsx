"use client";

import React, { useEffect, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { apiFetch } from "@/lib/api/client";
import { X, Sparkles, Layers, Sliders, Cpu, Palette, User, Save, Loader2 } from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { settingsApi } from "@/api/settingsApi";
import { BlueprintModalTab } from "./modal/BlueprintModalTab";
import { WaterfallModalTab } from "./modal/WaterfallModalTab";
import { QuotasModalTab } from "./modal/QuotasModalTab";
import { McpModalTab, McpToolInfo } from "./modal/McpModalTab";
import { AppearanceModalTab } from "./modal/AppearanceModalTab";
import { ProfileModalTab } from "./modal/ProfileModalTab";
import {
  formatExclusionList, getOrCreateDeviceFingerprint, isDeviceExcluded,
  loadTrackingExclusions, parseExclusionList, saveTrackingExclusions, toggleDeviceExclusion,
} from "@/lib/trackingExclusion";

export type SettingsCategoryId = "blueprint" | "waterfall" | "quotas" | "mcp" | "appearance" | "profile";

interface CategoryMeta {
  id: SettingsCategoryId;
  label: string;
  description: string;
  icon: React.ElementType;
  group: "operations" | "system";
}

const SETTINGS_CATEGORIES: CategoryMeta[] = [
  { id: "blueprint", label: "Hustle & Blueprint", description: "Autonomy mode, delivery pipeline steps, and target package values", icon: Sparkles, group: "operations" },
  { id: "waterfall", label: "Discovery Waterfall", description: "4-tier Maps and search queries with multi-source fallback routing", icon: Layers, group: "operations" },
  { id: "quotas", label: "Quotas & Safety Caps", description: "Daily channel limits, batch size, and dry-run safety simulation", icon: Sliders, group: "operations" },
  { id: "mcp", label: "MCP & Integrations", description: "AI Provider keys (Gemini / Groq) and Antigravity stdio MCP server", icon: Cpu, group: "system" },
  { id: "appearance", label: "Appearance & UI", description: "Theme styling, reduced motion, and compact table density", icon: Palette, group: "system" },
  { id: "profile", label: "Operator Profile", description: "Operator identity, monogram badge, and message sign-off", icon: User, group: "system" },
];

export function SettingsModal() {
  const {
    settingsModalOpen, setSettingsModalOpen, settingsTab, setSettingsTab,
    activeHustle, notify, loadAll, themeMode, setThemeMode,
    operatorProfile, updateOperatorProfile, setActiveTab,
  } = useCRM();

  const [mounted, setMounted] = useState<boolean>(false);
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(
    (settingsTab as SettingsCategoryId) || "blueprint"
  );

  useEffect(() => {
    if (settingsTab && SETTINGS_CATEGORIES.some((c) => c.id === settingsTab)) {
      setActiveCategory(settingsTab as SettingsCategoryId);
    }
  }, [settingsTab]);

  const [settingsAutonomy, setSettingsAutonomy] = useState<"copilot" | "autopilot">("copilot");
  const [settingsQuery, setSettingsQuery] = useState<string>("");
  const [settingsMinDays, setSettingsMinDays] = useState<number>(3);
  const [settingsWaLimit, setSettingsWaLimit] = useState<number>(15);
  const [settingsIgLimit, setSettingsIgLimit] = useState<number>(15);
  const [settingsEmailLimit, setSettingsEmailLimit] = useState<number>(30);
  const [settingsIgDiscovery, setSettingsIgDiscovery] = useState<boolean>(false);
  const [settingsBatchSize, setSettingsBatchSize] = useState<number>(25);
  const [settingsDryRun, setSettingsDryRun] = useState<boolean>(true);
  const [deviceFingerprint, setDeviceFingerprint] = useState<string>("");
  const [excludedIpsInput, setExcludedIpsInput] = useState<string>("");
  const [excludedFingerprintsInput, setExcludedFingerprintsInput] = useState<string>("");

  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(() => {
    if (typeof window !== "undefined") return localStorage.getItem("crm_animations_enabled") !== "false";
    return true;
  });
  const [compactDensity, setCompactDensity] = useState<boolean>(() => {
    if (typeof window !== "undefined") return localStorage.getItem("crm_compact_density") === "true";
    return false;
  });

  const [mcpCopied, setMcpCopied] = useState<boolean>(false);
  const [mcpTools, setMcpTools] = useState<McpToolInfo[]>([]);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ tools: McpToolInfo[] }>("/api/mcp-tools")
      .then((res) => {
        if (!cancelled && Array.isArray(res?.tools)) setMcpTools(res.tools);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const [aiProvider, setAiProvider] = useState<"auto" | "local_cli" | "gemini" | "groq">("auto");
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>("");
  const [groqKeyInput, setGroqKeyInput] = useState<string>("");
  const [hasGeminiKey, setHasGeminiKey] = useState<boolean>(false);
  const [hasGroqKey, setHasGroqKey] = useState<boolean>(false);
  const [hasLocalCli, setHasLocalCli] = useState<boolean>(false);
  const [testingConnection, setTestingConnection] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; model?: string } | null>(null);

  const [profileName, setProfileName] = useState<string>(operatorProfile?.name || "Ankur Tyagi");
  const [profileRole, setProfileRole] = useState<string>(operatorProfile?.role || "CRM Architect");
  const [profileInitials, setProfileInitials] = useState<string>(operatorProfile?.initials || "AT");
  const [profileSignoff, setProfileSignoff] = useState<string>(operatorProfile?.signoff || "Ankur");
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    const stored = loadTrackingExclusions();
    setDeviceFingerprint(getOrCreateDeviceFingerprint());
    setExcludedIpsInput(formatExclusionList(stored.ips));
    setExcludedFingerprintsInput(formatExclusionList(stored.fingerprints));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setSettingsModalOpen((prev) => !prev);
      } else if (e.key === "Escape" && settingsModalOpen) {
        e.preventDefault();
        setSettingsModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [settingsModalOpen, setSettingsModalOpen]);

  useEffect(() => {
    if (!settingsModalOpen) return;
    settingsApi
      .getAISettings()
      .then((res) => {
        setAiProvider(res.provider || "auto");
        setGeminiKeyInput(res.gemini_api_key || "");
        setGroqKeyInput(res.groq_api_key || "");
        setHasGeminiKey(res.has_gemini_key);
        setHasGroqKey(res.has_groq_key);
        setHasLocalCli(res.has_local_cli);
      })
      .catch((err) => {
        console.warn("Failed to load AI settings:", err);
      });
  }, [settingsModalOpen]);

  useEffect(() => {
    if (!activeHustle) return;
    setSettingsAutonomy(activeHustle.autonomy_mode || "copilot");
    setSettingsQuery(activeHustle.search_query || "dental clinic in South Delhi");
    setSettingsMinDays(activeHustle.minimum_stock_days || 3);
    setSettingsWaLimit(activeHustle.channel_limits?.whatsapp ?? 15);
    setSettingsIgLimit(activeHustle.channel_limits?.instagram ?? 15);
    setSettingsEmailLimit(activeHustle.channel_limits?.email ?? 30);
    const isDental = activeHustle.slug.includes("dental") || activeHustle.name.toLowerCase().includes("dental");
    setSettingsIgDiscovery(isDental ? false : (activeHustle.pipeline_steps || []).includes("find_instagram"));
    setSettingsBatchSize(activeHustle.channel_limits?.batch_size ?? 25);
    setSettingsDryRun(activeHustle.channel_limits?.dry_run !== false);
  }, [activeHustle]);

  useEffect(() => {
    if (operatorProfile) {
      setProfileName(operatorProfile.name || "Ankur Tyagi");
      setProfileRole(operatorProfile.role || "CRM Architect");
      setProfileInitials(operatorProfile.initials || "AT");
      setProfileSignoff(operatorProfile.signoff || "Ankur");
    }
  }, [operatorProfile]);

  const isDentalHustle = Boolean(
    activeHustle?.slug.includes("dental") || activeHustle?.name.toLowerCase().includes("dental")
  );

  const handleSaveAll = async () => {
    if (!activeHustle) return;
    setIsSaving(true);
    const baseSteps = ["find_maps_4tier", "verify_no_website", "research_2source", "channel_check", "build_3_demos", "verify_http_200", "sync_batch_json"];
    if (!isDentalHustle && settingsIgDiscovery) baseSteps.unshift("find_instagram");

    updateOperatorProfile({
      name: profileName.trim(),
      role: profileRole.trim(),
      initials: profileInitials.trim().toUpperCase() || "AT",
      signoff: profileSignoff.trim() || profileName.split(" ")[0] || "Ankur",
    });

    const normalizedIps = parseExclusionList(excludedIpsInput);
    const normalizedFingerprints = parseExclusionList(excludedFingerprintsInput);
    saveTrackingExclusions({ ips: normalizedIps, fingerprints: normalizedFingerprints });
    setExcludedIpsInput(formatExclusionList(normalizedIps));
    setExcludedFingerprintsInput(formatExclusionList(normalizedFingerprints));

    try {
      await settingsApi.updateHustle(activeHustle.id, {
        autonomy_mode: settingsAutonomy,
        search_query: settingsQuery,
        minimum_stock_days: settingsMinDays,
        pipeline_steps: baseSteps,
        channel_limits: {
          whatsapp: settingsWaLimit,
          instagram: settingsIgLimit,
          email: settingsEmailLimit,
          batch_size: settingsBatchSize,
          dry_run: settingsDryRun,
        },
      });
      await settingsApi.updateAISettings({
        provider: aiProvider,
        gemini_api_key: geminiKeyInput.trim() || undefined,
        groq_api_key: groqKeyInput.trim() || undefined,
      });
      notify("All settings & configurations saved successfully", "ok");
      await loadAll();
      setSettingsModalOpen(false);
    } catch (err: any) {
      console.error("Save all settings error:", err);
      notify(err.message || "Failed to save settings", "err");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestAIConnection = async (targetProvider?: string) => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const prov = targetProvider || aiProvider;
      let keyToTest: string | undefined;
      if (prov === "gemini" && geminiKeyInput && !geminiKeyInput.includes("••••")) keyToTest = geminiKeyInput.trim();
      else if (prov === "groq" && groqKeyInput && !groqKeyInput.includes("••••")) keyToTest = groqKeyInput.trim();
      const res = await settingsApi.testAIConnection({ provider: prov, api_key: keyToTest });
      setTestResult(res);
      notify(res.message, res.ok ? "ok" : "err");
    } catch (err: any) {
      const msg = err.message || "Failed to reach AI service";
      setTestResult({ ok: false, message: msg });
      notify(msg, "err");
    } finally {
      setTestingConnection(false);
    }
  };

  const mcpConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        { mcpServers: { herald: { command: "python3", args: ["backend/mcp_server.py"], env: { CRM_ENV: "production", PYTHONPATH: "." } } } },
        null,
        2
      ),
    []
  );

  const handleCopyMcp = async () => {
    try {
      await navigator.clipboard.writeText(mcpConfigSnippet);
      setMcpCopied(true);
      notify("MCP config copied to clipboard", "ok");
      setTimeout(() => setMcpCopied(false), 2500);
    } catch {
      notify("Failed to copy MCP config", "err");
    }
  };

  const isCurrExcluded = isDeviceExcluded(parseExclusionList(excludedFingerprintsInput), deviceFingerprint);
  const handleToggleThisDevice = () => {
    const fp = deviceFingerprint || getOrCreateDeviceFingerprint();
    if (!deviceFingerprint) setDeviceFingerprint(fp);
    setExcludedFingerprintsInput(formatExclusionList(toggleDeviceExclusion(parseExclusionList(excludedFingerprintsInput), fp).list));
  };

  if (!mounted || !settingsModalOpen) return null;

  const operationsCategories = SETTINGS_CATEGORIES.filter((c) => c.group === "operations");
  const systemCategories = SETTINGS_CATEGORIES.filter((c) => c.group === "system");

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={() => setSettingsModalOpen(false)}
      className="fixed inset-0 top-0 left-0 w-screen h-screen z-[99999] bg-black/60 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150 overflow-hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl w-[92vw] h-[88vh] bg-white dark:bg-[#18181B] rounded-2xl border border-slate-200/90 dark:border-white/[0.1] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
      >
        <div className="px-6 py-3 border-b border-slate-100 dark:border-white/[0.08] flex items-center justify-between shrink-0 bg-white dark:bg-[#1C1C1F]">
          <h2 id="settings-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Settings</h2>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            title="Close (Esc)"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="w-60 sm:w-68 border-r border-slate-100 dark:border-white/[0.08] p-3 space-y-4 bg-slate-50/50 dark:bg-white/[0.01] overflow-y-auto shrink-0">
            <div className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Operations</div>
              {operationsCategories.map((cat) => {
                const Icon = cat.icon;
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => { setActiveCategory(cat.id); setSettingsTab(cat.id); }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer text-left ${isActive ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs" : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]"}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="border-t border-slate-200/60 dark:border-white/[0.06] mx-2" />
            <div className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Platform &amp; System</div>
              {systemCategories.map((cat) => {
                const Icon = cat.icon;
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => { setActiveCategory(cat.id); setSettingsTab(cat.id); }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer text-left ${isActive ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs" : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]"}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-3 mt-3 border-t border-slate-200/80 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => { setSettingsModalOpen(false); setActiveTab("settings"); }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-all cursor-pointer"
              >
                <span>All settings</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {activeCategory === "blueprint" && (
              <BlueprintModalTab activeHustle={activeHustle} settingsAutonomy={settingsAutonomy} setSettingsAutonomy={setSettingsAutonomy} settingsMinDays={settingsMinDays} setSettingsMinDays={setSettingsMinDays} />
            )}
            {activeCategory === "waterfall" && (
              <WaterfallModalTab settingsQuery={settingsQuery} setSettingsQuery={setSettingsQuery} isDentalHustle={isDentalHustle} settingsIgDiscovery={settingsIgDiscovery} setSettingsIgDiscovery={setSettingsIgDiscovery} />
            )}
            {activeCategory === "quotas" && (
              <>
                <QuotasModalTab settingsDryRun={settingsDryRun} setSettingsDryRun={setSettingsDryRun} settingsBatchSize={settingsBatchSize} setSettingsBatchSize={setSettingsBatchSize} settingsWaLimit={settingsWaLimit} setSettingsWaLimit={setSettingsWaLimit} settingsIgLimit={settingsIgLimit} setSettingsIgLimit={setSettingsIgLimit} settingsEmailLimit={settingsEmailLimit} setSettingsEmailLimit={setSettingsEmailLimit} />
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.06] text-xs">
                  <div className="flex items-center justify-between gap-4">
                    <div className="space-y-0.5 max-w-sm">
                      <div className="font-semibold text-slate-900 dark:text-white">Tracking Exclusion List</div>
                      <div className="text-slate-500 dark:text-zinc-400">Ignore demo opens from internal IPs or device fingerprints. Current device: <code className="font-mono text-[11px]">{deviceFingerprint || "..."}</code></div>
                    </div>
                    <button type="button" onClick={handleToggleThisDevice} className={`px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer text-xs shrink-0 ${isCurrExcluded ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60" : "bg-slate-100 dark:bg-zinc-800/60 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700"}`}>
                      {isCurrExcluded ? "This device excluded" : "Exclude this device"}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 block"><span className="font-semibold text-slate-700 dark:text-zinc-300">Excluded IP addresses</span><textarea rows={2} value={excludedIpsInput} onChange={(e) => setExcludedIpsInput(e.target.value)} placeholder="127.0.0.1" className="w-full bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none" /></label>
                    <label className="space-y-1 block"><span className="font-semibold text-slate-700 dark:text-zinc-300">Excluded device fingerprints</span><textarea rows={2} value={excludedFingerprintsInput} onChange={(e) => setExcludedFingerprintsInput(e.target.value)} placeholder="dev_a1b2c3d4" className="w-full bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none" /></label>
                  </div>
                </div>
              </>
            )}
            {activeCategory === "mcp" && (
              <McpModalTab aiProvider={aiProvider} setAiProvider={setAiProvider} geminiKeyInput={geminiKeyInput} setGeminiKeyInput={setGeminiKeyInput} groqKeyInput={groqKeyInput} setGroqKeyInput={setGroqKeyInput} hasGeminiKey={hasGeminiKey} hasGroqKey={hasGroqKey} hasLocalCli={hasLocalCli} testingConnection={testingConnection} testResult={testResult} handleTestAIConnection={handleTestAIConnection} mcpTools={mcpTools} mcpConfigSnippet={mcpConfigSnippet} mcpCopied={mcpCopied} handleCopyMcp={handleCopyMcp} />
            )}
            {activeCategory === "appearance" && (
              <AppearanceModalTab themeMode={themeMode} setThemeMode={setThemeMode} animationsEnabled={animationsEnabled} setAnimationsEnabled={setAnimationsEnabled} compactDensity={compactDensity} setCompactDensity={setCompactDensity} />
            )}
            {activeCategory === "profile" && (
              <ProfileModalTab profileName={profileName} setProfileName={setProfileName} profileRole={profileRole} setProfileRole={setProfileRole} profileInitials={profileInitials} setProfileInitials={setProfileInitials} profileSignoff={profileSignoff} setProfileSignoff={setProfileSignoff} />
            )}
          </div>
        </div>

        <div className="px-6 py-2.5 border-t border-slate-100 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#1C1C1F] flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-400 font-medium">
            Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] font-mono text-[10px]">ESC</kbd> to dismiss
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => setSettingsModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAll}
              className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white shadow-sm flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
            >
              {isSaving ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Saving...</span></> : <><Save className="w-3.5 h-3.5" /><span>Save Settings</span></>}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
