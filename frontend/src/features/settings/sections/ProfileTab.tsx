"use client";

import React from "react";
import { User } from "lucide-react";

interface ProfileTabProps {
  profileName: string;
  setProfileName: (v: string) => void;
  profileRole: string;
  setProfileRole: (v: string) => void;
  profileInitials: string;
  setProfileInitials: (v: string) => void;
  profileSignoff: string;
  setProfileSignoff: (v: string) => void;
  updateOperatorProfile: (patch: { name?: string; role?: string; initials?: string; signoff?: string }) => void;
}

export function ProfileTab({
  profileName,
  setProfileName,
  profileRole,
  setProfileRole,
  profileInitials,
  setProfileInitials,
  profileSignoff,
  setProfileSignoff,
  updateOperatorProfile,
}: ProfileTabProps) {
  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-700/60">
          <div className="w-14 h-14 rounded-2xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center font-bold text-lg shadow-md shrink-0">
            {profileInitials || "AT"}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{profileName || "Ankur Tyagi"}</div>
            <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">{profileRole || "CRM Architect"}</div>
            <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
              Sign-off: &quot;{profileSignoff || "Ankur"}&quot;
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700 dark:text-zinc-300">Operator Full Name</label>
            <input
              type="text"
              value={profileName}
              onChange={(e) => {
                setProfileName(e.target.value);
                updateOperatorProfile({ name: e.target.value });
              }}
              placeholder="e.g. Ankur Tyagi"
              className="w-full bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-700 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white transition-all"
            />
            <span className="text-[10px] text-slate-400">Appears in the sidebar user card and system reports.</span>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700 dark:text-zinc-300">Operator Role / Title</label>
            <input
              type="text"
              value={profileRole}
              onChange={(e) => {
                setProfileRole(e.target.value);
                updateOperatorProfile({ role: e.target.value });
              }}
              placeholder="e.g. CRM Architect"
              className="w-full bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-700 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white transition-all"
            />
            <span className="text-[10px] text-slate-400">Displayed beneath your name in the workspace navigation.</span>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700 dark:text-zinc-300">Avatar Monogram Initials (2 Letters)</label>
            <input
              type="text"
              maxLength={3}
              value={profileInitials}
              onChange={(e) => {
                const val = e.target.value.toUpperCase();
                setProfileInitials(val);
                updateOperatorProfile({ initials: val });
              }}
              placeholder="e.g. AT"
              className="w-full bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-700 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl px-3 py-2.5 text-xs font-mono font-bold text-slate-900 dark:text-white transition-all"
            />
            <span className="text-[10px] text-slate-400">Rendered in circular and rounded avatar badges across the app.</span>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700 dark:text-zinc-300">Default WhatsApp / Pitch Sign-Off Name</label>
            <input
              type="text"
              value={profileSignoff}
              onChange={(e) => {
                setProfileSignoff(e.target.value);
                updateOperatorProfile({ signoff: e.target.value });
              }}
              placeholder="e.g. Ankur"
              className="w-full bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-700 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white transition-all"
            />
            <span className="text-[10px] text-slate-400">Used in Overview greeting and outbound WhatsApp pitch templates.</span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/30 border border-slate-200/60 dark:border-zinc-700/60 text-[11px] text-slate-400 flex items-center gap-2">
          <User className="w-4 h-4 text-slate-500 shrink-0" />
          <span>Herald is client-authenticated. Operator identity is stored in local storage and persists across page reloads.</span>
        </div>
      </div>
    </div>
  );
}
