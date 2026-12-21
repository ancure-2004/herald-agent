"use client";

import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { useCRM } from "@/context/CRMContext";
import { settingsApi } from "@/api/settingsApi";
import { BlueprintTab } from "./sections/BlueprintTab";
import { WaterfallTab } from "./sections/WaterfallTab";
import { QuotasTab } from "./sections/QuotasTab";
import { McpTab } from "./sections/McpTab";
import { AppearanceTab } from "./sections/AppearanceTab";
import { ProfileTab } from "./sections/ProfileTab";

const TAB_METADATA: Record<string, { title: string; subtitle: string }> = {
  blueprint: {
    title: "Hustle Blueprint & Autonomy",
    subtitle: "Configure target market parameters and autopilot execution mode",
  },
  waterfall: {
    title: "Discovery Waterfall & Sources",
    subtitle: "4-tier multi-source Maps and Web discovery routing with strict zero DB re-use",
  },
  quotas: {
    title: "Quotas, Caps & Safety Invariants",
    subtitle: "Daily outbound batch limits, channel caps, and safety guardrails",
  },
  mcp: {
    title: "MCP Server & Tool Registry",
    subtitle: "JSON-RPC 2.0 stdio MCP server for Antigravity, Claude Code, and Cursor",
  },
  appearance: {
    title: "Appearance & UI Preferences",
    subtitle: "Themes, motion preferences, and density configuration for Herald",
  },
  profile: {
    title: "Operator Profile & Identity",
    subtitle: "Local operator credentials, monogram badge, and outreach sign-off signature",
  },
};

export function HustleSettingsView() {
  const {
    activeHustle,
    notify,
    loadAll,
    settingsTab,
    themeMode,
    setThemeMode,
    operatorProfile,
    updateOperatorProfile,
  } = useCRM();

  const [settingsAutonomy, setSettingsAutonomy] = useState<"copilot" | "autopilot">("copilot");
  const [settingsQuery, setSettingsQuery] = useState<string>("");
  const [settingsMinDays, setSettingsMinDays] = useState<number>(3);
  const [settingsWaLimit, setSettingsWaLimit] = useState<number>(15);
  const [settingsIgLimit, setSettingsIgLimit] = useState<number>(15);
  const [settingsEmailLimit, setSettingsEmailLimit] = useState<number>(30);
  const [settingsIgDiscovery, setSettingsIgDiscovery] = useState<boolean>(false);
  const [settingsBatchSize, setSettingsBatchSize] = useState<number>(25);
  const [settingsDryRun, setSettingsDryRun] = useState<boolean>(true);

  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(() => {
    if (typeof window !== "undefined") return localStorage.getItem("crm_animations_enabled") !== "false";
    return true;
  });
  const [compactDensity, setCompactDensity] = useState<boolean>(() => {
    if (typeof window !== "undefined") return localStorage.getItem("crm_compact_density") === "true";
    return false;
  });
  const [autoExpandConsoles, setAutoExpandConsoles] = useState<boolean>(() => {
    if (typeof window !== "undefined") return localStorage.getItem("crm_auto_expand_consoles") !== "false";
    return true;
  });

  const [mcpCopied, setMcpCopied] = useState<boolean>(false);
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

  useEffect(() => {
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
  }, []);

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

  if (!activeHustle) return null;

  const isDentalHustle = activeHustle.slug.includes("dental") || activeHustle.name.toLowerCase().includes("dental");
  const currentTab = TAB_METADATA[settingsTab] || TAB_METADATA.blueprint;

  const handleSaveAISettings = async () => {
    try {
      const payload: { provider: string; gemini_api_key?: string; groq_api_key?: string } = { provider: aiProvider };
      if (geminiKeyInput && !geminiKeyInput.includes("••••")) payload.gemini_api_key = geminiKeyInput.trim();
      if (groqKeyInput && !groqKeyInput.includes("••••")) payload.groq_api_key = groqKeyInput.trim();
      const res = await settingsApi.updateAISettings(payload);
      setAiProvider(res.provider);
      setGeminiKeyInput(res.gemini_api_key || "");
      setGroqKeyInput(res.groq_api_key || "");
      setHasGeminiKey(res.has_gemini_key);
      setHasGroqKey(res.has_groq_key);
      setHasLocalCli(res.has_local_cli);
      notify("AI provider settings saved!", "ok");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save AI settings", "err");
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
      setTestResult({ ok: res.ok, message: res.message, model: res.model });
      notify(res.message, res.ok ? "ok" : "err");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Connection test failed";
      setTestResult({ ok: false, message: msg });
      notify(msg, "err");
    } finally {
      setTestingConnection(false);
    }
  };

  const persistQuickSetting = async (patch: { dry_run?: boolean; batch_size?: number }) => {
    const prevDryRun = settingsDryRun;
    const prevBatch = settingsBatchSize;
    const nextDryRun = patch.dry_run ?? settingsDryRun;
    const nextBatch = patch.batch_size ?? settingsBatchSize;
    setSettingsDryRun(nextDryRun);
    setSettingsBatchSize(nextBatch);
    try {
      await settingsApi.updateHustle(activeHustle.id, {
        channel_limits: {
          whatsapp: Number(settingsWaLimit),
          instagram: Number(settingsIgLimit),
          email: Number(settingsEmailLimit),
          batch_size: Number(nextBatch) || 25,
          dry_run: nextDryRun,
        },
      } as any);
      await loadAll();
      notify(patch.dry_run !== undefined ? (nextDryRun ? "Switched to DRY-RUN safe mode" : "Switched to LIVE SEND mode") : `Batch size set to ${nextBatch}`);
    } catch (err) {
      setSettingsDryRun(prevDryRun);
      setSettingsBatchSize(prevBatch);
      notify(err instanceof Error ? err.message : "Failed to update setting", "err");
    }
  };

  const handleSaveHustleSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const baseSteps = ["find_maps_4tier", "verify_no_website", "research_2source", "channel_check", "build_3_demos", "verify_http_200", "sync_batch_json"];
    if (!isDentalHustle && settingsIgDiscovery) baseSteps.unshift("find_instagram");

    updateOperatorProfile({
      name: profileName.trim() || "Ankur Tyagi",
      role: profileRole.trim() || "CRM Architect",
      initials: (profileInitials.trim() || "AT").toUpperCase(),
      signoff: profileSignoff.trim() || "Ankur",
    });

    try {
      await settingsApi.updateHustle(activeHustle.id, {
        autonomy_mode: settingsAutonomy,
        search_query: settingsQuery,
        minimum_stock_days: Number(settingsMinDays),
        channel_limits: {
          whatsapp: Number(settingsWaLimit),
          instagram: Number(settingsIgLimit),
          email: Number(settingsEmailLimit),
          batch_size: Number(settingsBatchSize) || 25,
          dry_run: Boolean(settingsDryRun),
        },
        pipeline_steps: baseSteps,
      } as any);
      notify("Settings and preferences saved successfully!");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to update hustle settings", "err");
    }
  };

  const handleToggleAnimations = () => {
    const next = !animationsEnabled;
    setAnimationsEnabled(next);
    localStorage.setItem("crm_animations_enabled", String(next));
    document.documentElement.classList.toggle("reduce-motion", !next);
    notify(next ? "UI animations enabled" : "UI animations reduced");
  };

  const handleToggleDensity = () => {
    const next = !compactDensity;
    setCompactDensity(next);
    localStorage.setItem("crm_compact_density", String(next));
    notify(next ? "Compact table density enabled" : "Standard table density enabled");
  };

  const handleToggleAutoExpand = () => {
    const next = !autoExpandConsoles;
    setAutoExpandConsoles(next);
    localStorage.setItem("crm_auto_expand_consoles", String(next));
    notify(next ? "Auto-expand execution consoles enabled" : "Execution consoles collapsed by default");
  };

  const mcpConfigSnippet = JSON.stringify(
    { mcpServers: { "herald-mcp": { command: "/path/to/herald/backend/.venv/bin/python3", args: ["/path/to/herald/backend/mcp_server.py"] } } },
    null,
    2
  );

  const handleCopyMcp = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(mcpConfigSnippet);
      setMcpCopied(true);
      notify("MCP config snippet copied to clipboard!");
      setTimeout(() => setMcpCopied(false), 2200);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-12">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/80 dark:border-zinc-800 px-6 py-4 shadow-xs flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">{currentTab.title}</h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{currentTab.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => handleSaveHustleSettings()}
          className="bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-all flex items-center gap-2 cursor-pointer active:scale-[0.98]"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Settings</span>
        </button>
      </div>

      {settingsTab === "blueprint" && (
        <BlueprintTab
          activeHustle={activeHustle}
          settingsAutonomy={settingsAutonomy}
          setSettingsAutonomy={setSettingsAutonomy}
          settingsQuery={settingsQuery}
          setSettingsQuery={setSettingsQuery}
        />
      )}
      {settingsTab === "waterfall" && (
        <WaterfallTab
          isDentalHustle={isDentalHustle}
          settingsIgDiscovery={settingsIgDiscovery}
          setSettingsIgDiscovery={setSettingsIgDiscovery}
        />
      )}
      {settingsTab === "quotas" && (
        <QuotasTab
          settingsDryRun={settingsDryRun}
          settingsBatchSize={settingsBatchSize}
          setSettingsBatchSize={setSettingsBatchSize}
          settingsMinDays={settingsMinDays}
          setSettingsMinDays={setSettingsMinDays}
          settingsWaLimit={settingsWaLimit}
          setSettingsWaLimit={setSettingsWaLimit}
          settingsIgLimit={settingsIgLimit}
          setSettingsIgLimit={setSettingsIgLimit}
          settingsEmailLimit={settingsEmailLimit}
          setSettingsEmailLimit={setSettingsEmailLimit}
          persistQuickSetting={persistQuickSetting}
        />
      )}
      {settingsTab === "mcp" && (
        <McpTab
          aiProvider={aiProvider}
          setAiProvider={setAiProvider}
          geminiKeyInput={geminiKeyInput}
          setGeminiKeyInput={setGeminiKeyInput}
          groqKeyInput={groqKeyInput}
          setGroqKeyInput={setGroqKeyInput}
          hasGeminiKey={hasGeminiKey}
          hasGroqKey={hasGroqKey}
          hasLocalCli={hasLocalCli}
          testingConnection={testingConnection}
          testResult={testResult}
          handleTestAIConnection={handleTestAIConnection}
          handleSaveAISettings={handleSaveAISettings}
          mcpConfigSnippet={mcpConfigSnippet}
          mcpCopied={mcpCopied}
          handleCopyMcp={handleCopyMcp}
        />
      )}
      {settingsTab === "appearance" && (
        <AppearanceTab
          themeMode={themeMode}
          setThemeMode={setThemeMode}
          animationsEnabled={animationsEnabled}
          handleToggleAnimations={handleToggleAnimations}
          compactDensity={compactDensity}
          handleToggleDensity={handleToggleDensity}
          autoExpandConsoles={autoExpandConsoles}
          handleToggleAutoExpand={handleToggleAutoExpand}
        />
      )}
      {settingsTab === "profile" && (
        <ProfileTab
          profileName={profileName}
          setProfileName={setProfileName}
          profileRole={profileRole}
          setProfileRole={setProfileRole}
          profileInitials={profileInitials}
          setProfileInitials={setProfileInitials}
          profileSignoff={profileSignoff}
          setProfileSignoff={setProfileSignoff}
          updateOperatorProfile={updateOperatorProfile}
        />
      )}
    </div>
  );
}
