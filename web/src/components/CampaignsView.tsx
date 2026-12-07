import React, { useState } from 'react';
import { Compass, MapPin, Play, Plus, RotateCcw, Trash2, Users } from 'lucide-react';
import type { Campaign, Character55e, StarterAdventure } from '@road-trip-dm/shared';
import { api } from '../api';

interface CampaignsViewProps {
  campaigns: Campaign[];
  adventures: StarterAdventure[];
  characters: Character55e[];
  onStartCampaign: (campaignId: string, isResume: boolean) => Promise<void>;
  onReload: () => Promise<void>;
}

export const CampaignsView: React.FC<CampaignsViewProps> = ({
  campaigns,
  adventures,
  characters,
  onStartCampaign,
  onReload,
}) => {
  const [selectedPartyIds, setSelectedPartyIds] = useState<string[]>(() =>
    characters.slice(0, 2).map((c) => c.id),
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customPremise, setCustomPremise] = useState('');
  const [customLocation, setCustomLocation] = useState('Whispering Crossroads');
  const [customTone, setCustomTone] = useState('Classic Heroic Road-Trip');
  const [launching, setLaunching] = useState<string | null>(null);

  const togglePartyMember = (id: string) => {
    setSelectedPartyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleLaunchAdventure = async (adv: StarterAdventure) => {
    const party =
      selectedPartyIds.length > 0
        ? selectedPartyIds
        : characters.slice(0, 2).map((c) => c.id);
    setLaunching(adv.id);
    try {
      const res = await api.createCampaign({
        adventureId: adv.id,
        partyCharacterIds: party,
      });
      await onReload();
      await onStartCampaign(res.campaign.id, false);
    } finally {
      setLaunching(null);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    const party =
      selectedPartyIds.length > 0
        ? selectedPartyIds
        : characters.slice(0, 2).map((c) => c.id);
    setLaunching('custom');
    try {
      const res = await api.createCampaign({
        title: customTitle.trim(),
        premise:
          customPremise.trim() ||
          'A custom D&D 5.5e adventure tailored for hands-free driving play.',
        tone: customTone,
        startingLocation: customLocation.trim() || 'The Open Road',
        partyCharacterIds: party,
      });
      setCustomTitle('');
      setCustomPremise('');
      await onReload();
      await onStartCampaign(res.campaign.id, false);
    } finally {
      setLaunching(null);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteCampaign(id);
    await onReload();
  };

  return (
    <div className="space-y-6">
      {/* Party Selector */}
      <div className="rounded-3xl border border-slate-800 bg-slatecard p-6">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-lantern" />
          <h2 className="text-lg font-bold text-white">Select Car Party for New Adventures</h2>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Pick who is riding along (1–5 characters). These characters will join any starter or custom campaign you launch below.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {characters.map((ch) => {
            const active = selectedPartyIds.includes(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => togglePartyMember(ch.id)}
                className={`rounded-2xl border px-4 py-2.5 text-left text-sm transition ${
                  active
                    ? 'border-lantern bg-amber-500/20 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500'
                }`}
              >
                <div className="font-bold">{ch.name}</div>
                <div className="text-xs opacity-80">
                  {ch.classes.map((c) => `${c.name} ${c.level}`).join('/')} • {ch.playerName}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Saved Drives (Multi-drive Resume) */}
      {campaigns.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xl font-bold text-white">Saved Drives</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-800 bg-slatecard p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-lantern">
                        {camp.combat.active ? `In Combat (Round ${camp.combat.round})` : camp.tone}
                      </span>
                      <h3 className="mt-1 text-lg font-bold text-white">{camp.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(camp.id)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                    {camp.location}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-300">
                    {camp.summaryRecap || camp.premise}
                  </p>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onStartCampaign(camp.id, true)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-lantern px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Resume Drive (with Recap)
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Starter One-Shots */}
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-bold text-white">
          <Compass className="h-5 w-5 text-lantern" />
          Starter Road-Trip One-Shots
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {adventures.map((adv) => (
            <div
              key={adv.id}
              className="flex flex-col justify-between rounded-3xl border border-slate-800 bg-slatecard p-5"
            >
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>{adv.recommendedLevels}</span>
                  <span>~{adv.estimatedDriveMinutes} min drive</span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-white">{adv.title}</h3>
                <p className="mt-1 text-xs font-medium text-slate-400">{adv.subtitle}</p>
                <p className="mt-3 text-sm text-slate-300">{adv.premise}</p>
              </div>
              <button
                type="button"
                disabled={launching !== null}
                onClick={() => handleLaunchAdventure(adv)}
                className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {launching === adv.id ? 'Starting...' : 'Start Drive'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Custom Campaign */}
      <form
        onSubmit={handleCreateCustom}
        className="space-y-4 rounded-3xl border border-slate-800 bg-slatecard p-6"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Plus className="h-5 w-5 text-lantern" />
          Create Custom Campaign
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            required
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Campaign Title"
            className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
          />
          <input
            value={customLocation}
            onChange={(e) => setCustomLocation(e.target.value)}
            placeholder="Starting Location"
            className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
          />
          <input
            value={customTone}
            onChange={(e) => setCustomTone(e.target.value)}
            placeholder="Tone (e.g. Gritty Mystery)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
          />
        </div>
        <textarea
          rows={2}
          value={customPremise}
          onChange={(e) => setCustomPremise(e.target.value)}
          placeholder="Adventure hook / premise..."
          className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white"
        />
        <button
          type="submit"
          disabled={launching !== null}
          className="rounded-2xl bg-lantern px-6 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
        >
          Launch Custom Drive
        </button>
      </form>
    </div>
  );
};
