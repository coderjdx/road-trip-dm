import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Car,
  Compass,
  HelpCircle,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import type { Campaign, Character55e } from '@road-trip-dm/shared';
import type { MaskedSettings } from '../api';

interface WelcomeViewProps {
  campaigns: Campaign[];
  characters: Character55e[];
  activeCampaign: Campaign | null;
  settings: MaskedSettings | null;
  onContinueList: () => void;
  onResumeDirect: (campaignId: string) => Promise<void>;
  onReturnToActiveDrive: () => void;
  onNewAdventure: () => void;
  onManageCharacters: () => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  campaigns,
  characters,
  activeCampaign,
  settings,
  onContinueList,
  onResumeDirect,
  onReturnToActiveDrive,
  onNewAdventure,
  onManageCharacters,
  onOpenHelp,
  onOpenSettings,
}) => {
  const latestCampaign = campaigns[0] ?? null;

  return (
    <div className="mx-auto max-w-5xl space-y-8 py-4">
      {/* Hero Banner */}
      <section className="glass-card relative overflow-hidden rounded-3xl p-7 sm:p-10">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-12 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              D&amp;D 5.5e (2024) • Hands-Free Voice DM
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-wide text-white sm:text-5xl">
              Road Trip <span className="text-lantern">DM</span>
            </h1>
            <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
              Turn every highway drive into a full tabletop campaign. Speak naturally while the DM tracks Initiative, rolls every die, follows up on unused Bonus Actions &amp; Movement, and pauses for Reactions.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs">
            <div className="flex items-center justify-between gap-6">
              <span className="text-slate-400">DM Brain</span>
              <span className="font-bold uppercase text-amber-300">
                {settings?.provider || 'DEMO'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-6">
              <span className="text-slate-400">Listening Mode</span>
              <span className="font-bold text-emerald-300">
                {settings?.voiceMode === 'wake_word' ? `Wake ("${settings.wakeWord}")` : 'Conversational'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-6">
              <span className="text-slate-400">Hero Roster</span>
              <span className="font-bold text-slate-100">{characters.length} Ready</span>
            </div>
          </div>
        </div>
      </section>

      {/* Active Session Banner (if currently in a drive) */}
      {activeCampaign && (
        <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border-emerald-500/40 bg-emerald-950/20 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
              <Car className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Active Session Loaded
              </div>
              <div className="text-base font-bold text-white">
                {activeCampaign.title} — {activeCampaign.location}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onReturnToActiveDrive}
            className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <Play className="h-4 w-4" />
            Return to Drive Mode
          </button>
        </div>
      )}

      {/* 3 Primary Action Cards */}
      <section className="grid gap-5 md:grid-cols-3">
        {/* Card 1: Continue Saved Adventure */}
        <div className="glass-card flex flex-col justify-between rounded-3xl p-6 transition hover:border-amber-500/40">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-lantern">
                <RotateCcw className="h-6 w-6" />
              </div>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-bold text-slate-300">
                {campaigns.length} {campaigns.length === 1 ? 'Saved Drive' : 'Saved Drives'}
              </span>
            </div>

            <h2 className="mt-5 font-display text-xl font-bold text-white">
              Continue Saved Adventure
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Pick up an ongoing road trip right where you parked, with a spoken{' '}
              <span className="text-slate-200">“Previously on…”</span> recap.
            </p>

            {latestCampaign && (
              <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <div className="font-bold text-amber-300">Latest: {latestCampaign.title}</div>
                <div className="mt-0.5 text-slate-400">{latestCampaign.location}</div>
              </div>
            )}
          </div>

          <div className="mt-6 space-y-2">
            {latestCampaign ? (
              <>
                <button
                  type="button"
                  onClick={() => onResumeDirect(latestCampaign.id)}
                  className="lantern-glow flex w-full items-center justify-center gap-2 rounded-2xl bg-lantern px-4 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <Play className="h-4 w-4" />
                  Resume Latest Drive
                </button>
                <button
                  type="button"
                  onClick={onContinueList}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  Browse All Saved Drives
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onContinueList}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-3.5 text-sm font-semibold text-slate-300 hover:border-amber-500/40 hover:text-white"
              >
                No Saved Drives Yet
              </button>
            )}
          </div>
        </div>

        {/* Card 2: Create New Adventure */}
        <div className="glass-card flex flex-col justify-between rounded-3xl p-6 transition hover:border-emerald-500/40">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                <Compass className="h-6 w-6" />
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                3-Step Setup
              </span>
            </div>

            <h2 className="mt-5 font-display text-xl font-bold text-white">
              Create New Adventure
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Choose a road-trip one-shot or custom premise, assemble your party from already-created heroes, and hit the road.
            </p>
          </div>

          <button
            type="button"
            onClick={onNewAdventure}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            Set Up New Adventure
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Card 3: Manage Characters */}
        <div className="glass-card flex flex-col justify-between rounded-3xl p-6 transition hover:border-sky-500/40">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
                <Users className="h-6 w-6" />
              </div>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-bold text-sky-300">
                {characters.length} Heroes
              </span>
            </div>

            <h2 className="mt-5 font-display text-xl font-bold text-white">
              Manage Characters
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Create custom 5.5e sheets in advance, inspect the 5 pre-made characters, or import public sheets from D&amp;DBeyond.com.
            </p>
          </div>

          <button
            type="button"
            onClick={onManageCharacters}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-sky-500/40 bg-sky-500/15 px-4 py-3.5 text-sm font-bold text-sky-200 transition hover:bg-sky-500/25"
          >
            <Shield className="h-4 w-4" />
            Open Character Roster
          </button>
        </div>
      </section>

      {/* Secondary Help & Settings Row */}
      <section className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={onOpenHelp}
          className="glass-card flex items-center justify-between rounded-2xl p-5 text-left transition hover:border-amber-500/40"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
              <HelpCircle className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 font-bold text-white">
                Help &amp; How to Play
                <BookOpen className="h-3.5 w-3.5 text-violet-300" />
              </div>
              <p className="text-xs text-slate-400">
                Voice commands, 5.5e turn economy, D&amp;D Beyond import &amp; Android Auto guide.
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-slate-500" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="glass-card flex items-center justify-between rounded-2xl p-5 text-left transition hover:border-amber-500/40"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-800 text-amber-300">
              <Settings className="h-6 w-6" />
            </div>
            <div>
              <div className="font-bold text-white">AI Provider, Voice &amp; Dice Settings</div>
              <p className="text-xs text-slate-400">
                Configure Gemini/OpenAI keys, Conversational vs Wake-Word mode, or Manual Roll override.
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-slate-500" />
        </button>
      </section>
    </div>
  );
};
