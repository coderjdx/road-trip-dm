import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Mic,
  Play,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import type { Character55e, StarterAdventure } from '@road-trip-dm/shared';
import { api, type MaskedSettings } from '../api';

interface NewAdventureViewProps {
  adventures: StarterAdventure[];
  characters: Character55e[];
  settings: MaskedSettings | null;
  onLaunched: (campaignId: string) => Promise<void>;
  onGoToCharacters: () => void;
  onToggleVoiceMode: () => Promise<void>;
  onBack: () => void;
  onReload: () => Promise<void>;
}

const TONE_PRESETS = [
  'Classic Heroic Road-Trip',
  'Gritty Frontier Mystery',
  'Lighthearted Tavern Comedy',
  'High-Stakes Dungeon Delve',
];

export const NewAdventureView: React.FC<NewAdventureViewProps> = ({
  adventures,
  characters,
  settings,
  onLaunched,
  onGoToCharacters,
  onToggleVoiceMode,
  onBack,
  onReload,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<'starter' | 'custom'>('starter');
  const [levelFilter, setLevelFilter] = useState<'all' | 1 | 3 | 5 | 6 | 8 | 9>('all');
  const [selectedAdventureId, setSelectedAdventureId] = useState<string>(
    adventures[0]?.id || '',
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customLocation, setCustomLocation] = useState('Whispering Crossroads');
  const [customTone, setCustomTone] = useState(TONE_PRESETS[0]);
  const [customPremise, setCustomPremise] = useState('');

  const [selectedPartyIds, setSelectedPartyIds] = useState<string[]>(() =>
    characters.slice(0, 2).map((c) => c.id),
  );
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredAdventures =
    levelFilter === 'all'
      ? adventures
      : adventures.filter((a) => a.recommendedLevel === levelFilter);
  const selectedAdventure =
    filteredAdventures.find((a) => a.id === selectedAdventureId) ??
    filteredAdventures[0] ??
    adventures[0];
  const selectedCharacters = characters.filter((c) => selectedPartyIds.includes(c.id));

  const toggleCharacter = (id: string) => {
    setSelectedPartyIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const canProceedStep1 =
    mode === 'starter' ? Boolean(selectedAdventure) : customTitle.trim().length > 0;

  const handleLaunch = async () => {
    if (selectedPartyIds.length === 0) {
      setError('Pick at least one hero for your road trip party.');
      return;
    }
    setError(null);
    setLaunching(true);
    try {
      const res =
        mode === 'starter' && selectedAdventure
          ? await api.createCampaign({
              adventureId: selectedAdventure.id,
              partyCharacterIds: selectedPartyIds,
            })
          : await api.createCampaign({
              title: customTitle.trim(),
              premise:
                customPremise.trim() ||
                'A custom D&D 5.5e adventure tailored for hands-free driving play.',
              tone: customTone,
              startingLocation: customLocation.trim() || 'The Open Road',
              partyCharacterIds: selectedPartyIds,
            });
      await onReload();
      await onLaunched(res.campaign.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create adventure');
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header + Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Welcome
          </button>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Create New Adventure
          </h1>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-1.5 text-xs font-bold">
          {[
            [1, '1. Adventure'],
            [2, '2. Party'],
            [3, '3. Launch'],
          ].map(([num, label]) => (
            <button
              key={num}
              type="button"
              onClick={() => {
                if (num === 1 || (num === 2 && canProceedStep1) || (num === 3 && canProceedStep1 && selectedPartyIds.length > 0)) {
                  setStep(num as 1 | 2 | 3);
                }
              }}
              className={`rounded-xl px-3.5 py-2 transition ${
                step === num
                  ? 'bg-lantern text-slate-950'
                  : (num as number) < step
                    ? 'text-emerald-300 hover:bg-slate-900'
                    : 'text-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* STEP 1: Choose Adventure */}
      {step === 1 && (
        <div className="space-y-5">
          <div className="inline-flex rounded-2xl border border-slate-800 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setMode('starter')}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                mode === 'starter' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400'
              }`}
            >
              Starter Road-Trip One-Shots
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                mode === 'custom' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400'
              }`}
            >
              Custom Adventure
            </button>
          </div>

          {mode === 'starter' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['all', 'All Levels'],
                    [1, 'Level 1'],
                    [3, 'Level 3'],
                    [5, 'Level 5'],
                    [6, 'Level 6'],
                    [8, 'Level 8'],
                    [9, 'Level 9'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={String(val)}
                    type="button"
                    onClick={() => {
                      setLevelFilter(val);
                      if (val !== 'all') {
                        const match = adventures.find((a) => a.recommendedLevel === val);
                        if (match) setSelectedAdventureId(match.id);
                      }
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      levelFilter === val
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {filteredAdventures.map((adv) => {
                  const active = selectedAdventure?.id === adv.id;
                  return (
                    <button
                      key={adv.id}
                      type="button"
                      onClick={() => setSelectedAdventureId(adv.id)}
                      className={`glass-card flex flex-col justify-between rounded-3xl p-6 text-left transition ${
                        active
                          ? 'border-lantern ring-2 ring-amber-500/40'
                          : 'hover:border-slate-600'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-300">
                            Level {adv.recommendedLevel}
                          </span>
                          <span className="text-slate-400">~{adv.estimatedDriveMinutes} min</span>
                        </div>
                        <h3 className="mt-2 font-display text-lg font-bold text-white">
                          {adv.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400">{adv.subtitle}</p>
                        <p className="mt-3 text-sm leading-relaxed text-slate-300">{adv.premise}</p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs font-bold">
                        <span className="text-slate-400">{adv.startingLocation}</span>
                        {active && (
                          <span className="inline-flex items-center gap-1 text-lantern">
                            <Check className="h-4 w-4" /> Selected
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="glass-card space-y-4 rounded-3xl p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-slate-300">
                  Adventure Title *
                  <input
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. Midnight Express to Baldur's Gate"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
                  />
                </label>
                <label className="block text-sm font-semibold text-slate-300">
                  Starting Location
                  <input
                    value={customLocation}
                    onChange={(e) => setCustomLocation(e.target.value)}
                    placeholder="e.g. Rain-slicked Crossroads"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
                  />
                </label>
              </div>

              <div>
                <div className="mb-2 text-sm font-semibold text-slate-300">Tone</div>
                <div className="flex flex-wrap gap-2">
                  {TONE_PRESETS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCustomTone(t)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                        customTone === t
                          ? 'border-lantern bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-sm font-semibold text-slate-300">
                Opening Premise / Hook
                <textarea
                  rows={3}
                  value={customPremise}
                  onChange={(e) => setCustomPremise(e.target.value)}
                  placeholder="Describe the setting, mystery, or threat awaiting the party..."
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white"
                />
              </label>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!canProceedStep1}
              onClick={() => setStep(2)}
              className="lantern-glow inline-flex items-center gap-2 rounded-2xl bg-lantern px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              Next: Assemble Party
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Add Already-Created Characters */}
      {step === 2 && (
        <div className="space-y-5">
          <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                <Users className="h-5 w-5 text-lantern" />
                Add Characters to Your Party ({selectedPartyIds.length} Selected)
              </h2>
              <p className="text-xs text-slate-400">
                Choose from characters you already created or imported.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToCharacters}
              className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/20"
            >
              Need another hero? Manage Characters →
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {characters.map((ch) => {
              const selected = selectedPartyIds.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => toggleCharacter(ch.id)}
                  className={`glass-card flex flex-col justify-between rounded-2xl p-4 text-left transition ${
                    selected
                      ? 'border-emerald-400 bg-emerald-950/20 ring-2 ring-emerald-500/30'
                      : 'hover:border-slate-600'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                        {ch.source === 'premade'
                          ? 'Pre-Made'
                          : ch.source === 'dndbeyond'
                            ? 'D&D Beyond'
                            : 'Custom'}
                      </span>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <h3 className="mt-2 font-bold text-white">{ch.name}</h3>
                    <p className="text-xs text-slate-400">
                      Lv {ch.level} {ch.species} {ch.classes.map((c) => c.name).join('/')} •{' '}
                      <span className="text-slate-200">{ch.playerName}</span>
                    </p>
                  </div>

                  <div className="mt-3 flex items-center gap-2 text-xs font-bold">
                    <span className="rounded-lg bg-slate-900 px-2 py-1 text-emerald-300">
                      HP {ch.maxHp}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-sky-300">
                      <Shield className="h-3 w-3" /> AC {ch.ac}
                    </span>
                    {ch.weapons[0]?.mastery && (
                      <span className="rounded-lg bg-amber-500/15 px-2 py-1 text-amber-300">
                        {ch.weapons[0].mastery}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="flex justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-2xl border border-slate-700 px-5 py-3 text-sm font-bold text-slate-300"
            >
              ← Back
            </button>
            <button
              type="button"
              disabled={selectedPartyIds.length === 0}
              onClick={() => setStep(3)}
              className="lantern-glow inline-flex items-center gap-2 rounded-2xl bg-lantern px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              Next: Pre-Drive Briefing
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Pre-Drive Briefing & Launch */}
      {step === 3 && (
        <div className="glass-card space-y-6 rounded-3xl p-7">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-lantern">
              <Compass className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Pre-Drive Briefing
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                {mode === 'starter' ? selectedAdventure?.title : customTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                {mode === 'starter' ? selectedAdventure?.premise : customPremise || 'Custom road-trip campaign.'}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Assembled Party ({selectedCharacters.length})
              </div>
              <div className="mt-2.5 space-y-2">
                {selectedCharacters.map((c) => (
                  <div key={c.id} className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-white">
                      {c.name} <span className="text-xs text-slate-400">({c.playerName})</span>
                    </span>
                    <span className="text-xs text-emerald-300">
                      HP {c.maxHp} • AC {c.ac}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-400">
                  <Sparkles className="h-4 w-4 text-amber-300" /> AI DM Brain
                </span>
                <span className="font-bold uppercase text-amber-300">
                  {settings?.provider || 'DEMO'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-400">
                  <Mic className="h-4 w-4 text-emerald-400" /> Voice Mode
                </span>
                <button
                  type="button"
                  onClick={onToggleVoiceMode}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-bold text-emerald-300 hover:border-emerald-500"
                >
                  {settings?.voiceMode === 'wake_word'
                    ? `Wake-Word ("${settings.wakeWord}")`
                    : 'Conversational'}
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Once you click launch, the DM will read the opening scene aloud and automatically open the microphone for hands-free play.
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-2xl border border-slate-700 px-5 py-3.5 text-sm font-bold text-slate-300"
            >
              ← Change Party
            </button>
            <button
              type="button"
              disabled={launching}
              onClick={handleLaunch}
              className="lantern-glow inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-8 py-4 text-base font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Play className="h-5 w-5" />
              {launching ? 'Starting Drive...' : 'Start Hands-Free Drive'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
