import React from 'react';
import { ArrowLeft, Compass, MapPin, Play, RotateCcw, Swords, Trash2, Users } from 'lucide-react';
import type { Campaign, Character55e } from '@road-trip-dm/shared';
import { api } from '../api';

interface ContinueAdventureViewProps {
  campaigns: Campaign[];
  characters: Character55e[];
  onResume: (campaignId: string) => Promise<void>;
  onCreateNew: () => void;
  onBack: () => void;
  onReload: () => Promise<void>;
}

export const ContinueAdventureView: React.FC<ContinueAdventureViewProps> = ({
  campaigns,
  characters,
  onResume,
  onCreateNew,
  onBack,
  onReload,
}) => {
  const handleDelete = async (id: string) => {
    await api.deleteCampaign(id);
    await onReload();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
            Continue Saved Adventure
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Resuming speaks a <span className="text-slate-200">“Previously on…”</span> recap and restarts hands-free DM mode.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          <Compass className="h-4 w-4" />
          New Adventure
        </button>
      </div>

      {campaigns.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center">
          <RotateCcw className="mx-auto h-12 w-12 text-slate-500" />
          <h2 className="mt-4 text-xl font-bold text-white">No Saved Adventures Yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Once you start a drive, your party’s HP, location, combat state, and transcript save automatically so you can pick up on your next trip.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-6 rounded-2xl bg-lantern px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Create Your First Adventure
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {campaigns.map((camp) => {
            const partyNames = camp.partyCharacterIds
              .map((id) => characters.find((c) => c.id === id)?.name)
              .filter(Boolean);

            return (
              <div
                key={camp.id}
                className="glass-card flex flex-col justify-between rounded-3xl p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                          camp.combat.active
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {camp.combat.active && <Swords className="h-3 w-3" />}
                        {camp.combat.active ? `Combat • Round ${camp.combat.round}` : camp.tone}
                      </span>
                      <h3 className="mt-2 font-display text-xl font-bold text-white">
                        {camp.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(camp.id)}
                      className="rounded-xl p-2 text-slate-500 hover:bg-red-500/10 hover:text-red-400"
                      title="Delete saved adventure"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                    <MapPin className="h-3.5 w-3.5" />
                    {camp.location}
                  </p>

                  {partyNames.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {partyNames.map((n) => (
                        <span
                          key={n}
                          className="rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-0.5 text-xs font-medium text-slate-200"
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-300">
                    {camp.summaryRecap || camp.premise}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onResume(camp.id)}
                  className="lantern-glow mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-lantern px-4 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <Play className="h-4 w-4" />
                  Resume Drive (with Spoken Recap)
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
