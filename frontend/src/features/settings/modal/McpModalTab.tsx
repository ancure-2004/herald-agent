"use client";

import React from "react";
import { Check, CheckCircle2, Copy, Cpu, Loader2, Shield, Zap } from "lucide-react";

export interface McpToolInfo {
  name: string;
  description: string;
  schema: string;
}

interface McpModalTabProps {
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
  mcpTools: McpToolInfo[];
  mcpConfigSnippet: string;
  mcpCopied: boolean;
  handleCopyMcp: () => void;
}

export function McpModalTab({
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
  mcpTools,
  mcpConfigSnippet,
  mcpCopied,
  handleCopyMcp,
}: McpModalTabProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">AI Provider &amp; Model Engine</span>
          <button
            type="button"
            disabled={testingConnection}
            onClick={() => handleTestAIConnection()}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] font-semibold text-[11px] text-slate-800 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            {testingConnection ? <><Loader2 className="w-3 h-3 animate-spin text-amber-500" /><span>Testing...</span></> : <><Zap className="w-3 h-3 text-emerald-500" /><span>Test Connection</span></>}
          </button>
        </div>

        {testResult && (
          <div className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${testResult.ok ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200" : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"}`}>
            <div className="flex items-center gap-2">
              {testResult.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Shield className="w-4 h-4 text-rose-500 shrink-0" />}
              <span>{testResult.message}</span>
            </div>
            {testResult.model && <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/60 dark:bg-zinc-900/60 shrink-0">{testResult.model}</span>}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${isSelected ? "border-zinc-900 dark:border-white bg-slate-50 dark:bg-zinc-800/80 shadow-xs" : "border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 hover:border-slate-300 dark:hover:border-zinc-700"}`}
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
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-y border-slate-100 dark:border-white/[0.06] text-xs">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Gemini API Key (BYOK)</div>
            <div className="text-slate-500 dark:text-zinc-400">{hasGeminiKey ? "Key configured in environment" : "Free key at aistudio.google.com"}</div>
          </div>
          <input type="password" value={geminiKeyInput} onChange={(e) => setGeminiKeyInput(e.target.value)} placeholder={hasGeminiKey ? "••••••••••••••••" : "Paste AIzaSy... key"} className="w-64 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none" />
        </div>
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Groq API Key (BYOK)</div>
            <div className="text-slate-500 dark:text-zinc-400">{hasGroqKey ? "Key configured in environment" : "Free key at console.groq.com"}</div>
          </div>
          <input type="password" value={groqKeyInput} onChange={(e) => setGroqKeyInput(e.target.value)} placeholder={hasGroqKey ? "••••••••••••••••" : "Paste gsk_... key"} className="w-64 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none" />
        </div>
      </div>

      <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-zinc-900/40 border border-slate-200/80 dark:border-zinc-800 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-zinc-900 dark:text-white" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">Herald Operations MCP Server</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-semibold">v2.0.0</span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-mono font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Ready / Stdio (JSON-RPC 2.0)
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Registered MCP Tools ({mcpTools.length})</span>
          <span className="text-[10px] font-mono text-slate-400">SSOT: backend/mcp_server.py</span>
        </div>
        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {mcpTools.map((tool) => (
            <div key={tool.name} className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60 flex flex-col gap-1 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">{tool.name}</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-zinc-700/60 text-slate-700 dark:text-zinc-300 break-all max-w-full">{tool.schema}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">{tool.description}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Harness JSON Configuration</span>
          <button type="button" onClick={handleCopyMcp} className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">
            {mcpCopied ? <><Check className="w-3.5 h-3.5 text-emerald-500" /><span>Copied</span></> : <><Copy className="w-3.5 h-3.5" /><span>Copy JSON</span></>}
          </button>
        </div>
        <pre className="p-3 rounded-xl bg-slate-900 dark:bg-black/60 text-emerald-400 font-mono text-[11px] overflow-x-auto border border-slate-800 dark:border-white/[0.08]">{mcpConfigSnippet}</pre>
      </div>
    </div>
  );
}
