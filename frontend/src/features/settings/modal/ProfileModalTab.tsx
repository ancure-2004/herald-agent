"use client";

import React from "react";

interface ProfileModalTabProps {
  profileName: string;
  setProfileName: (v: string) => void;
  profileRole: string;
  setProfileRole: (v: string) => void;
  profileInitials: string;
  setProfileInitials: (v: string) => void;
  profileSignoff: string;
  setProfileSignoff: (v: string) => void;
}

export function ProfileModalTab({
  profileName,
  setProfileName,
  profileRole,
  setProfileRole,
  profileInitials,
  setProfileInitials,
  profileSignoff,
  setProfileSignoff,
}: ProfileModalTabProps) {
  return (
    <div className="space-y-6">
      <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-y border-slate-100 dark:border-white/[0.06] text-xs">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Operator Name</div>
            <div className="text-slate-500 dark:text-zinc-400">Display name shown in user menu and logged action trails</div>
          </div>
          <input type="text" value={profileName} onChange={(e) => setProfileName(e.target.value)} className="w-56 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none" />
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Role Designation</div>
            <div className="text-slate-500 dark:text-zinc-400">Operational title (e.g. CRM Architect, Growth Lead)</div>
          </div>
          <input type="text" value={profileRole} onChange={(e) => setProfileRole(e.target.value)} className="w-56 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none" />
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Badge Initials</div>
            <div className="text-slate-500 dark:text-zinc-400">2-character monogram badge shown in the sidebar avatar</div>
          </div>
          <input type="text" maxLength={3} value={profileInitials} onChange={(e) => setProfileInitials(e.target.value.toUpperCase())} className="w-20 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-center text-slate-900 dark:text-white focus:outline-none" />
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5 max-w-sm">
            <div className="font-semibold text-slate-900 dark:text-white">Outreach Sign-Off</div>
            <div className="text-slate-500 dark:text-zinc-400">Closing signature appended to outbound cold WhatsApp &amp; Email pitches</div>
          </div>
          <input type="text" value={profileSignoff} onChange={(e) => setProfileSignoff(e.target.value)} className="w-56 bg-slate-50 dark:bg-[#18181B] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none" />
        </div>
      </div>
    </div>
  );
}
