import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Dices,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  Campaign,
  Character55e,
  DiceRollRecord,
  PendingReaction,
  TranscriptMessage,
} from '@road-trip-dm/shared';
import type { MaskedSettings } from '../api';
import type { VoiceLoopStatus } from '../hooks/useHandsFreeVoice';

interface DriveModeViewProps {
  campaign: Campaign | null;
  party: Character55e[];
  messages: TranscriptMessage[];
  settings: MaskedSettings | null;
  voiceActive: boolean;
  voicePaused: boolean;
  voiceStatus: VoiceLoopStatus;
  interimText: string;
  micLevel: number;
  voiceError: string | null;
  activeTtsEngine: 'ai' | 'browser';
  activeSttEngine: 'browser' | 'ai_mic';
  speechSupported: boolean;
  pendingReaction: PendingReaction | null;
  unusedEconomyHint: string | null;
  busy: boolean;
  onStartHandsFree: () => void;
  onStopHandsFree: () => void;
  onTogglePause: () => void;
  onInterruptAndListen: () => void;
  onFinishSpeakingNow: () => void;
  onToggleVoiceMode: () => void;
  onSendUtterance: (text: string, speakerName?: string, manualRollValue?: number) => Promise<void>;
  onEndTurn: () => Promise<void>;
  onResolveReaction: (useReaction: boolean, choice?: string) => Promise<void>;
  onRecap: () => Promise<void>;
  onRepeat: () => void;
  onGoToCampaigns: () => void;
}

export const DriveModeView: React.FC<DriveModeViewProps> = ({
  campaign,
  party,
  messages,
  settings,
  voiceActive,
  voicePaused,
  voiceStatus,
  interimText,
  micLevel,
  voiceError,
  activeTtsEngine,
  activeSttEngine,
  speechSupported,
  pendingReaction,
  unusedEconomyHint,
  busy,
  onStartHandsFree,
  onStopHandsFree,
  onTogglePause,
  onInterruptAndListen,
  onFinishSpeakingNow,
  onToggleVoiceMode,
  onSendUtterance,
  onEndTurn,
  onResolveReaction,
  onRecap,
  onRepeat,
  onGoToCampaigns,
}) => {
  const [textInput, setTextInput] = useState('');
  const [speakerName, setSpeakerName] = useState('');
  const [manualRoll, setManualRoll] = useState('');
  const [showTranscript, setShowTranscript] = useState(true);

  const activeCombatant = useMemo(() => {
    if (!campaign?.combat.active) return null;
    return campaign.combat.combatants[campaign.combat.turnIndex] ?? null;
  }, [campaign]);

  const activeCharacter = useMemo(() => {
    if (!activeCombatant?.characterId) return null;
    return party.find((p) => p.id === activeCombatant.characterId) ?? null;
  }, [activeCombatant, party]);

  const recentRolls = useMemo<DiceRollRecord[]>(() => {
    const collected: DiceRollRecord[] = [];
    for (const msg of messages) {
      if (msg.rolls) collected.push(...msg.rolls);
    }
    return collected.slice(-6).reverse();
  }, [messages]);

  const lastDmMessage = useMemo(
    () => [...messages].reverse().find((m) => m.role === 'dm'),
    [messages],
  );

  if (!campaign) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-800 bg-slatecard p-8 text-center shadow-2xl">
        <Sparkles className="mx-auto mb-4 h-12 w-12 text-lantern" />
        <h2 className="text-2xl font-bold text-white">No Active Drive Selected</h2>
        <p className="mt-2 text-slate-400">
          Pick one of the starter 5.5e adventures or resume a saved campaign to begin hands-free DM mode.
        </p>
        <button
          onClick={onGoToCampaigns}
          className="mt-6 rounded-2xl bg-lantern px-6 py-4 text-lg font-bold text-slate-950 transition hover:bg-amber-400"
        >
          Choose Adventure
        </button>
      </div>
    );
  }

  const orbConfig: Record<
    VoiceLoopStatus,
    { label: string; sub: string; ring: string; bg: string }
  > = {
    idle: {
      label: 'Tap to Start Hands-Free DM',
      sub: 'Voice loop is off',
      ring: 'border-slate-700',
      bg: 'bg-slate-900/90',
    },
    loading_voice: {
      label: 'Loading DM Voiceover...',
      sub: 'Generating audio for the next DM prompt — playback starts automatically',
      ring: 'border-amber-400/80 shadow-[0_0_32px_rgba(251,191,36,0.3)] animate-pulse',
      bg: 'bg-amber-500/10',
    },
    speaking: {
      label: 'DM is Speaking...',
      sub: 'Tap to interrupt & speak',
      ring: 'border-amber-400 orb-speaking',
      bg: 'bg-amber-500/15',
    },
    listening: {
      label: 'Listening to the Car...',
      sub: 'Speak naturally — say "Pause DM" or "End Turn" anytime',
      ring: 'border-emerald-400 orb-pulse',
      bg: 'bg-emerald-500/15',
    },
    wake_wait: {
      label: `Waiting for "${settings?.wakeWord || 'Hey DM'}"`,
      sub: 'Side chatter ignored in Wake-Word mode',
      ring: 'border-sky-500/70',
      bg: 'bg-sky-500/10',
    },
    paused: {
      label: 'DM Paused (Table Talk)',
      sub: `Say "${settings?.wakeWord || 'Hey DM'}" or "Resume DM" when ready`,
      ring: 'border-slate-500',
      bg: 'bg-slate-800/80',
    },
    thinking: {
      label: 'DM is Adjudicating...',
      sub: 'Rolling dice & checking 5.5e turn economy',
      ring: 'border-violet-400 shadow-[0_0_36px_rgba(139,92,246,0.35)]',
      bg: 'bg-violet-500/15',
    },
  };

  const effectiveStatus: VoiceLoopStatus =
    busy && voiceStatus !== 'loading_voice' && voiceStatus !== 'speaking'
      ? 'thinking'
      : voiceStatus;
  const orb = orbConfig[effectiveStatus];

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || busy) return;
    const manualNum = manualRoll.trim() ? Number(manualRoll.trim()) : undefined;
    const text = textInput.trim();
    setTextInput('');
    setManualRoll('');
    await onSendUtterance(text, speakerName || activeCombatant?.name || party[0]?.name, manualNum);
  };

  return (
    <div className="space-y-4">
      {/* Header Status Bar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-lantern">
              {campaign.combat.active ? `Combat • Round ${campaign.combat.round}` : 'Exploration'}
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-xs text-slate-400">{campaign.location}</span>
          </div>
          <h2 className="font-display text-lg font-bold text-white">{campaign.title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onToggleVoiceMode}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/60"
            title="Switch between Conversational auto-listen and Strict Wake-Word"
          >
            Mode: {settings?.voiceMode === 'wake_word' ? `Wake ("${settings.wakeWord}")` : 'Conversational'}
          </button>
          <span className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-amber-300">
            Voice:{' '}
            {activeTtsEngine === 'ai'
              ? settings?.provider === 'gemini'
                ? `Gemini ${settings.geminiVoice || 'Charon'}`
                : 'OpenAI TTS'
              : settings?.provider === 'gemini' && (settings.hasGeminiKey || settings.envGeminiKeyAvailable)
                ? `Gemini ${settings.geminiVoice || 'Charon'}`
                : 'Browser'}
          </span>
          <span className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-emerald-300">
            Mic: {activeSttEngine === 'ai_mic' ? 'AI Audio' : 'Web Speech'}
          </span>
        </div>
      </div>

      {voiceError && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-500/50 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
          <span>{voiceError}</span>
        </div>
      )}

      {voiceStatus === 'loading_voice' ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-amber-400" />
          <div>
            <div className="font-bold">Loading voiceover for the next DM prompt...</div>
            <div className="text-xs text-amber-200/80">
              Generating {settings?.provider === 'gemini' ? `Gemini ${settings.geminiVoice || 'Charon'}` : 'AI'} narration — audio will begin in a few seconds.
            </div>
          </div>
        </div>
      ) : busy && voiceStatus !== 'speaking' ? (
        <div className="flex items-center gap-3 rounded-2xl border border-violet-400/50 bg-violet-500/10 px-4 py-3 text-sm text-violet-100">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-violet-300" />
          <div>
            <div className="font-bold">Preparing the next DM prompt...</div>
            <div className="text-xs text-violet-200/80">
              Waiting for the Dungeon Master&apos;s response before loading voiceover.
            </div>
          </div>
        </div>
      ) : null}

      {!speechSupported && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
          <span>
            Voice capture is unavailable in this browser. You can use the text bar below or open in Chrome/Safari with HTTPS.
          </span>
        </div>
      )}

      {/* Pending Reaction Banner */}
      {pendingReaction && (
        <div className="rounded-2xl border-2 border-crimsonrx bg-red-950/50 p-4 shadow-lg">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-7 w-7 shrink-0 text-red-400" />
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-red-300">
                  Reaction Window — {pendingReaction.targetName}
                </div>
                <p className="text-base font-semibold text-white">
                  {pendingReaction.triggerDescription}
                </p>
                <p className="text-xs text-red-200">
                  Available: {pendingReaction.availableReactions.join(', ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {pendingReaction.availableReactions.map((rx) => (
                <button
                  key={rx}
                  disabled={busy}
                  onClick={() => onResolveReaction(true, rx)}
                  className="rounded-xl bg-red-500 px-4 py-3 text-sm font-bold text-white hover:bg-red-400 disabled:opacity-50"
                >
                  Use {rx}
                </button>
              ))}
              <button
                disabled={busy}
                onClick={() => onResolveReaction(false)}
                className="rounded-xl border border-red-400/50 bg-slate-900 px-4 py-3 text-sm font-semibold text-red-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Decline / Save Reaction
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Central Hands-Free Voice Cockpit */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-between rounded-3xl border border-slate-800 bg-slatecard p-6 lg:col-span-7">
          <button
            type="button"
            onClick={() => {
              if (!voiceActive) onStartHandsFree();
              else if (voiceStatus === 'speaking' || voiceStatus === 'loading_voice') onInterruptAndListen();
              else onStopHandsFree();
            }}
            className={`flex h-44 w-44 flex-col items-center justify-center rounded-full border-4 transition-all ${orb.ring} ${orb.bg}`}
          >
            {voiceStatus === 'loading_voice' ? (
              <Loader2 className="h-14 w-14 animate-spin text-amber-400" />
            ) : effectiveStatus === 'thinking' ? (
              <Loader2 className="h-14 w-14 animate-spin text-violet-400" />
            ) : voiceStatus === 'speaking' ? (
              <Volume2 className="h-14 w-14 text-amber-400" />
            ) : voiceActive && !voicePaused ? (
              <Mic className="h-14 w-14 text-emerald-400" />
            ) : (
              <MicOff className="h-14 w-14 text-slate-400" />
            )}
            <span className="mt-2 text-xs font-bold uppercase tracking-widest text-slate-200">
              {voiceStatus === 'loading_voice'
                ? 'Skip Voice'
                : voiceStatus === 'speaking'
                  ? 'Interrupt'
                  : voiceActive
                    ? 'Stop DM'
                    : 'Start DM'}
            </span>
          </button>

          <div className="mt-4 w-full text-center">
            <div className="text-xl font-bold text-white">{orb.label}</div>
            <div className="mt-1 text-sm text-slate-400">{orb.sub}</div>

            {(voiceStatus === 'listening' || voiceStatus === 'wake_wait' || voiceStatus === 'paused') && (
              <div className="mx-auto mt-3 max-w-xs space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span>Mic Input Level</span>
                  <span className={micLevel > 0.08 ? 'text-emerald-300' : 'text-slate-500'}>
                    {micLevel > 0.08 ? 'Hearing audio' : 'Listening...'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-75"
                    style={{ width: `${Math.max(4, Math.round(micLevel * 100))}%` }}
                  />
                </div>
                {activeSttEngine === 'ai_mic' && voiceStatus === 'listening' && (
                  <button
                    type="button"
                    onClick={onFinishSpeakingNow}
                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Done Speaking (Send Now)
                  </button>
                )}
              </div>
            )}

            {interimText && (
              <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-2 text-sm italic text-emerald-200">
                “{interimText}”
              </div>
            )}
          </div>

          {/* Latest DM Spoken Line */}
          {lastDmMessage && (
            <div className="mt-5 w-full rounded-2xl border border-amber-500/25 bg-slate-950/80 p-4">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-lantern">
                  Latest Spoken DM Prompt
                </span>
                {voiceStatus === 'loading_voice' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Loading voiceover...
                  </span>
                )}
              </div>
              <p className="text-base leading-relaxed text-slate-100">{lastDmMessage.content}</p>
            </div>
          )}

          {/* Oversized Driver-Friendly Controls */}
          <div className="mt-5 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              disabled={!voiceActive}
              onClick={onTogglePause}
              className="flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-3 py-3.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-40"
            >
              {voicePaused ? <Play className="h-4 w-4 text-emerald-400" /> : <Pause className="h-4 w-4 text-amber-400" />}
              {voicePaused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              disabled={!campaign.combat.active || busy}
              onClick={onEndTurn}
              className="flex items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 px-3 py-3.5 text-sm font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" />
              End Turn
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onRecap}
              className="flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-3 py-3.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4 text-sky-400" />
              Recap
            </button>
            <button
              type="button"
              onClick={onRepeat}
              className="flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-3 py-3.5 text-sm font-bold text-slate-100 hover:border-slate-500"
            >
              <Volume2 className="h-4 w-4 text-violet-400" />
              Repeat
            </button>
          </div>
        </div>

        {/* Right Panel: Turn Economy, Initiative & Live Dice */}
        <div className="space-y-4 lg:col-span-5">
          {/* 5.5e Turn Economy Card */}
          <div className="rounded-3xl border border-slate-800 bg-slatecard p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                5.5e Turn Economy
              </h3>
              {activeCombatant && (
                <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-lantern">
                  {activeCombatant.name}’s Turn
                </span>
              )}
            </div>

            {activeCombatant ? (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      activeCombatant.turnEconomy.actionUsed
                        ? 'border-slate-800 bg-slate-900/50 text-slate-500 line-through'
                        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    Action: {activeCombatant.turnEconomy.actionUsed ? 'Used' : 'Available'}
                  </div>
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      activeCombatant.turnEconomy.bonusActionUsed
                        ? 'border-slate-800 bg-slate-900/50 text-slate-500 line-through'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    Bonus Action: {activeCombatant.turnEconomy.bonusActionUsed ? 'Used' : 'Available'}
                  </div>
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      activeCombatant.turnEconomy.movementRemainingFt <= 0
                        ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                        : 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                    }`}
                  >
                    Move: {activeCombatant.turnEconomy.movementRemainingFt} /{' '}
                    {activeCombatant.turnEconomy.movementMaxFt} ft
                  </div>
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      !activeCombatant.turnEconomy.reactionAvailable
                        ? 'border-slate-800 bg-slate-900/50 text-slate-500 line-through'
                        : 'border-violet-500/40 bg-violet-500/10 text-violet-300'
                    }`}
                  >
                    Reaction: {activeCombatant.turnEconomy.reactionAvailable ? 'Ready' : 'Spent'}
                  </div>
                </div>

                {activeCharacter && !activeCombatant.turnEconomy.bonusActionUsed && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <span className="font-bold">Unused Bonus Actions: </span>
                    {activeCharacter.features
                      .filter((f) => f.actionType === 'bonus_action')
                      .map((f) => f.name)
                      .concat(
                        activeCharacter.inventory
                          .filter((i) => i.bonusActionUsable && i.quantity > 0)
                          .map((i) => `Drink ${i.name}`),
                      )
                      .join(', ') || 'Potion / Off-hand / Spell'}
                  </div>
                )}

                {unusedEconomyHint && (
                  <div className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300">
                    {unusedEconomyHint}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-400">
                Out of combat — speak freely! Initiative will auto-roll when combat starts.
              </p>
            )}
          </div>

          {/* Initiative / Party Health */}
          <div className="rounded-3xl border border-slate-800 bg-slatecard p-5">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              {campaign.combat.active ? 'Initiative Order' : 'Party Roster'}
            </h3>
            <div className="mt-3 space-y-2">
              {(campaign.combat.active
                ? campaign.combat.combatants
                : party.map((p) => ({
                    id: p.id,
                    name: p.name,
                    playerName: p.playerName,
                    isPlayer: true,
                    initiative: p.initiativeBonus,
                    maxHp: p.maxHp,
                    currentHp: p.currentHp,
                    ac: p.ac,
                    bloodied: p.currentHp <= Math.floor(p.maxHp / 2),
                  }))
              ).map((c, idx) => {
                const isTurn = campaign.combat.active && idx === campaign.combat.turnIndex;
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-sm ${
                      isTurn
                        ? 'border-lantern bg-amber-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {campaign.combat.active && (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-800 text-xs font-bold text-amber-300">
                          {c.initiative}
                        </span>
                      )}
                      <div>
                        <span className="font-semibold">{c.name}</span>
                        {c.bloodied && c.currentHp > 0 && (
                          <span className="ml-2 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-300">
                            Bloodied
                          </span>
                        )}
                        {c.currentHp <= 0 && (
                          <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-400">
                            Down
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-xs font-semibold text-slate-400">
                      HP {c.currentHp}/{c.maxHp} • AC {c.ac}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live App Dice Feed */}
          <div className="rounded-3xl border border-slate-800 bg-slatecard p-5">
            <div className="flex items-center gap-2">
              <Dices className="h-4 w-4 text-lantern" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Recent App Rolls
              </h3>
            </div>
            {recentRolls.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                App handles all rolls automatically by default.
              </p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {recentRolls.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-200">{r.rollerName}</span>{' '}
                      <span className="text-slate-400">• {r.label}</span>
                      {r.isCritical && (
                        <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-300">
                          CRIT!
                        </span>
                      )}
                      {r.isManualOverride && (
                        <span className="ml-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 font-bold text-sky-300">
                          MANUAL
                        </span>
                      )}
                    </div>
                    <div className="font-mono font-bold text-lantern">
                      {r.total}{' '}
                      <span className="text-slate-500">
                        ({r.formula} [{r.rolls.join(',')}])
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Text / Passenger Fallback & Transcript */}
      <div className="rounded-3xl border border-slate-800 bg-slatecard p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
            Session Log &amp; Keyboard Fallback
          </h3>
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="text-xs font-semibold text-lantern hover:underline"
          >
            {showTranscript ? 'Hide Log' : 'Show Log'}
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            value={speakerName}
            onChange={(e) => setSpeakerName(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-slate-200"
          >
            <option value="">Auto ({activeCombatant?.name || party[0]?.name || 'Party'})</option>
            {party.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name} ({p.playerName})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder='Type an action if not using voice (e.g. "I inspect the overturned crates")'
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-lantern focus:outline-none"
          />
          {settings?.manualRollOverride && (
            <input
              type="number"
              min={1}
              max={20}
              value={manualRoll}
              onChange={(e) => setManualRoll(e.target.value)}
              placeholder="d20"
              className="w-20 rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-white placeholder-slate-500"
              title="Optional Manual d20 Roll Override"
            />
          )}
          <button
            type="submit"
            disabled={busy || !textInput.trim()}
            className="flex items-center justify-center gap-2 rounded-xl bg-lantern px-5 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>

        {showTranscript && (
          <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl border px-4 py-3 text-sm ${
                  m.role === 'dm'
                    ? 'border-amber-500/25 bg-slate-950/80 text-slate-100'
                    : m.role === 'player'
                      ? 'border-emerald-500/25 bg-emerald-950/20 text-emerald-100'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400'
                }`}
              >
                <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                  {m.speakerName}
                </div>
                <p>{m.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
