"use client";

import React from "react";
import { Check, CheckCircle2, Copy, Cpu, Save, Shield, Sparkles, Zap } from "lucide-react";

const REAL_MCP_TOOLS = [
  { name: "add_lead", description: "Ingest a single new lead directly into CRM with duplicate contact checks (phone/IG) and auto-slugging.", schema: "name, doctor_name?, locality?, city?, address?, primary_phone?, email?, instagram_handle?, preferred_channel?, next_action?, deal_value_inr?, hustle_id?" },
  { name: "bulk_add_leads", description: "Bulk ingest multiple leads with deduplication, atomic database commit, and per-lead success/skip reporting.", schema: "leads, hustle_id?" },
  { name: "send_message", description: "Draft or send an external outreach message with explicit safety check (requires confirmed=True to transmit).", schema: "lead_id, text, channel?, confirmed?" },
  { name: "log_call", description: "Log a completed call note for a lead, automatically generating structured summaries and next steps.", schema: "lead_id, raw_text, duration_seconds?, outcome?" },
  { name: "run_discovery", description: "Run lead discovery waterfall (Google Places -> Serper -> Brave -> Playwright) with locality/query targeting and stop_after stages.", schema: "locality?, limit?, stop_after?, hustle_id?" },
  { name: "run_demo_factory", description: "Trigger the Autopilot Demo Factory to scaffold websites, validate gates, and record Playwright demo videos for staged leads.", schema: "batch_id?, batch_size?, testing_mode?, hustle_id?" },
  { name: "run_batch_outreach", description: "Execute batch outreach across WhatsApp, Instagram, or Email with dry_run safety verification.", schema: "channel?, batch_id?, dry_run?, clinic_id?, hustle_id?" },
  { name: "list_leads", description: "List CRM leads with stage_id, locality, or text search filters ordered by intent and fit scores.", schema: "stage_id?, locality?, search?, limit?, hustle_id?" },
  { name: "get_lead_dossier", description: "Retrieve comprehensive lead details including verified facts, packages, commitments, and demo URLs.", schema: "lead_id" },
  { name: "move_lead_stage", description: "Move a lead to a new Kanban stage with strict SSOT stage/status syncing and optional next action update.", schema: "lead_id, stage_id, next_action?" },
  { name: "get_lead_activity", description: "Retrieve full activity timeline and audit log for a lead: past call logs, message history, tracking events, and terminal logs.", schema: "lead_id, limit?" },
];

interface McpTabProps {
  aiProvider: "auto" | "local_cli" | "gemini" | "groq";
  setAiProvider: (p: "auto" | "local_cli" | "gemini" | "groq") => void;
  geminiKeyInput: string;
  setGeminiKeyInput: (v: string) => void;
  groqKeyInput: string;
  setGroqKeyInput: (v: string) => void;
  hasGeminiKey: boolean;
  hasGroqKey: boolean;
  hasLocalCli: boolean;
  testingConnection: boolean;
  testResult: { ok: boolean; message: string; model?: string } | null;
  handleTestAIConnection: () => void;
  handleSaveAISettings: () => void;
  mcpConfigSnippet: string;
  mcpCopied: boolean;
  handleCopyMcp: () => void;
}

export function McpTab({
  aiProvider,
  setAiProvider,
  geminiKeyInput,
  setGeminiKeyInput,
  groqKeyInput,
  setGroqKeyInput,
  hasGeminiKey,
  hasGroqKey,
  hasLocalCli,
  testingConnection,
  testResult,
  handleTestAIConnection,
  handleSaveAISettings,
  mcpConfigSnippet,
  mcpCopied,
  handleCopyMcp,
}: McpTabProps) {
  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">AI Provider &amp; Model Engine</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Choose how AI features (Ask &amp; Do, AI Reply Suggestions, AI Call Briefs) are powered. Zero silent fallbacks: real AI is used across all suggestions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleTestAIConnection()}
              disabled={testingConnection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Zap className={`w-3.5 h-3.5 ${testingConnection ? "animate-spin text-amber-500" : "text-emerald-500"}`} />
              <span>{testingConnection ? "Testing..." : "Test Connection"}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAISettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save AI Config</span>
            </button>
          </div>
        </div>

        {testResult && (
          <div className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${testResult.ok ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200" : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"}`}>
            <div className="flex items-center gap-2">
              {testResult.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Shield className="w-4 h-4 text-rose-500 shrink-0" />}
              <span>{testResult.message}</span>
            </div>
            {testResult.model && (
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/60 dark:bg-zinc-900/60 shrink-0">{testResult.model}</span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {[
            { id: "auto", label: "Auto (Recommended)", desc: "Prioritizes Gemini BYOK, then Groq, then local agy CLI bridge.", badge: "Adaptive" },
            { id: "local_cli", label: "Local CLI Bridge", desc: "Zero API cost via local agy CLI (gemini-3.8-flash-low).", badge: hasLocalCli ? "Installed" : "Not Found", badgeColor: hasLocalCli ? "text-emerald-500" : "text-amber-500" },
            { id: "gemini", label: "Gemini BYOK", desc: "Direct REST API call to gemini-2.5-flash with your own key.", badge: hasGeminiKey ? "Key Saved" : "No Key", badgeColor: hasGeminiKey ? "text-emerald-500" : "text-slate-400" },
            { id: "groq", label: "Groq BYOK", desc: "High-speed Llama-3.3-70b-versatile via Groq REST API.", badge: hasGroqKey ? "Key Saved" : "No Key", badgeColor: hasGroqKey ? "text-emerald-500" : "text-slate-400" },
          ].map((p) => {
            const isSelected = aiProvider === p.id;
            return (
              <div
                key={p.id}
                onClick={() => setAiProvider(p.id as "auto" | "local_cli" | "gemini" | "groq")}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${isSelected ? "border-zinc-900 dark:border-white bg-slate-50 dark:bg-zinc-800/80 shadow-xs" : "border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 hover:border-slate-300 dark:hover:border-zinc-700"}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{p.label}</span>
                    <span className={`text-[10px] font-mono font-bold ${p.badgeColor || "text-slate-500"}`}>{p.badge}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">{p.desc}</p>
                </div>
                <div className="pt-2 flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                  <span>{isSelected ? "Active Provider" : "Click to select"}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-zinc-800">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>Gemini API Key (BYOK)</span>
              <span className="text-[10px] font-mono text-slate-400">gemini-2.5-flash</span>
            </label>
            <input type="password" value={geminiKeyInput} onChange={(e) => setGeminiKeyInput(e.target.value)} placeholder={hasGeminiKey ? "•••••••••••••••• (configured)" : "Paste AIzaSy... key"} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950 font-mono text-xs text-slate-800 dark:text-zinc-200 focus:outline-hidden focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-400" />
            <p className="text-[10px] text-slate-400">Free tier keys at aistudio.google.com. Stored securely and masked.</p>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>Groq API Key (BYOK)</span>
              <span className="text-[10px] font-mono text-slate-400">llama-3.3-70b-versatile</span>
            </label>
            <input type="password" value={groqKeyInput} onChange={(e) => setGroqKeyInput(e.target.value)} placeholder={hasGroqKey ? "•••••••••••••••• (configured)" : "Paste gsk_... key"} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950 font-mono text-xs text-slate-800 dark:text-zinc-200 focus:outline-hidden focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-400" />
            <p className="text-[10px] text-slate-400">Free tier keys at console.groq.com. Stored securely and masked.</p>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex items-start justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-zinc-900 dark:text-white" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Herald Operations MCP Server</h3>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-semibold">v2.0.0</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              JSON-RPC 2.0 stdio server exposing production CRM intelligence, lead ingestion, communications, and batch autopilot execution to Antigravity, Claude Code, and Cursor.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-mono font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Ready / Stdio (v2.0.0)
          </span>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Registered MCP Tools ({REAL_MCP_TOOLS.length})</h4>
          <span className="text-[10px] font-mono text-slate-400">SSOT: backend/mcp_server.py</span>
        </div>
        <div className="space-y-2">
          {REAL_MCP_TOOLS.map((tool) => (
            <div key={tool.name} className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">{tool.name}</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-200/70 dark:bg-zinc-700/60 text-slate-700 dark:text-zinc-300 break-all max-w-full">{tool.schema}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">{tool.description}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Quick Harness Configuration Snippet</h4>
            <p className="text-[11px] text-slate-400 mt-0.5">Paste into your Antigravity, Claude Code, or Cursor settings file to connect.</p>
          </div>
          <button
            type="button"
            onClick={handleCopyMcp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-zinc-900 hover:text-white dark:bg-zinc-800 dark:hover:bg-zinc-100 dark:hover:text-zinc-900 text-xs font-medium text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
          >
            {mcpCopied ? <><Check className="w-3.5 h-3.5 text-emerald-500" /><span>Copied!</span></> : <><Copy className="w-3.5 h-3.5" /><span>Copy Config</span></>}
          </button>
        </div>
        <pre className="p-3.5 rounded-xl bg-zinc-950 text-zinc-200 font-mono text-[11px] overflow-x-auto leading-relaxed border border-zinc-800">{mcpConfigSnippet}</pre>
      </div>
    </div>
  );
}
