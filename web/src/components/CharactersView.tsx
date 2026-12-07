import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  Plus,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Character55e, WeaponMastery } from '@road-trip-dm/shared';
import { api } from '../api';
import { CharacterSheetModal } from './CharacterSheetModal';

interface CharactersViewProps {
  characters: Character55e[];
  onReload: () => Promise<void>;
  onBack: () => void;
}

const MASTERY_OPTIONS: WeaponMastery[] = [
  'Cleave',
  'Graze',
  'Nick',
  'Push',
  'Sap',
  'Slow',
  'Topple',
  'Vex',
];

export const CharactersView: React.FC<CharactersViewProps> = ({
  characters,
  onReload,
  onBack,
}) => {
  const [subTab, setSubTab] = useState<'roster' | 'create' | 'import'>('roster');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'premade' | 'custom' | 'dndbeyond'>('all');
  const [viewingCharacter, setViewingCharacter] = useState<Character55e | null>(null);

  const [ddbUrl, setDdbUrl] = useState('');
  const [ddbPlayerName, setDdbPlayerName] = useState('');
  const [ddbRawJson, setDdbRawJson] = useState('');
  const [showRawJson, setShowRawJson] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [importing, setImporting] = useState(false);

  // Custom character builder state
  const [name, setName] = useState('');
  const [playerName, setPlayerName] = useState('Driver');
  const [species, setSpecies] = useState('Human');
  const [background, setBackground] = useState('Wayfarer');
  const [className, setClassName] = useState('Fighter');
  const [level, setLevel] = useState(3);
  const [maxHp, setMaxHp] = useState(28);
  const [ac, setAc] = useState(16);
  const [str, setStr] = useState(16);
  const [dex, setDex] = useState(14);
  const [con, setCon] = useState(14);
  const [intScore, setIntScore] = useState(10);
  const [wis, setWis] = useState(12);
  const [cha, setCha] = useState(10);
  const [weaponName, setWeaponName] = useState('Longsword');
  const [weaponMastery, setWeaponMastery] = useState<WeaponMastery>('Sap');
  const [bonusActionFeature, setBonusActionFeature] = useState('Second Wind');
  const [creating, setCreating] = useState(false);

  const filteredCharacters = useMemo(() => {
    if (sourceFilter === 'all') return characters;
    return characters.filter((c) => c.source === sourceFilter);
  }, [characters, sourceFilter]);

  const handleImportDdb = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    setImportStatus(null);
    try {
      const res = await api.importDndBeyond({
        urlOrId: showRawJson ? undefined : ddbUrl,
        rawJson: showRawJson ? ddbRawJson : undefined,
        playerName: ddbPlayerName || undefined,
      });
      setImportStatus({
        type: 'ok',
        text: `Imported ${res.character.name} (Level ${res.character.level} ${res.character.classes
          .map((c) => c.name)
          .join('/')}, AC ${res.character.ac}, HP ${res.character.maxHp}). ${
          res.warnings.length > 0 ? res.warnings.join(' ') : ''
        }`,
      });
      setDdbUrl('');
      setDdbRawJson('');
      await onReload();
    } catch (err) {
      setImportStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Import failed',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const atkBonus = Math.floor((Math.max(str, dex) - 10) / 2) + Math.ceil(level / 4) + 1;
      await api.createCharacter({
        name: name.trim(),
        playerName: playerName.trim() || 'Player',
        species,
        background,
        classes: [{ name: className, level }],
        level,
        abilities: { str, dex, con, int: intScore, wis, cha },
        maxHp,
        currentHp: maxHp,
        ac,
        speedFt: 30,
        weapons: [
          {
            name: weaponName || 'Longsword',
            attackBonus: atkBonus,
            damageDice: '1d8+3',
            damageType: 'Slashing',
            properties: [],
            mastery: weaponMastery,
            rangeFt: 5,
          },
        ],
        features: [
          ...(bonusActionFeature.trim()
            ? [
                {
                  name: bonusActionFeature.trim(),
                  actionType: 'bonus_action' as const,
                  summary: 'Class or character Bonus Action.',
                },
              ]
            : []),
          {
            name: 'Opportunity Attack',
            actionType: 'reaction' as const,
            summary: 'Melee strike when an enemy leaves your reach.',
            reactionTrigger: 'leaves_reach',
          },
        ],
        inventory: [
          { name: 'Potion of Healing', quantity: 1, isConsumable: true, bonusActionUsable: true },
        ],
      });
      setName('');
      await onReload();
      setSubTab('roster');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteCharacter(id);
    await onReload();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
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
            Manage Characters
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Create or import 5.5e heroes in advance, then add them to any adventure later.
          </p>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/80 p-1.5">
          <button
            type="button"
            onClick={() => setSubTab('roster')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'roster' ? 'bg-lantern text-slate-950' : 'text-slate-300 hover:bg-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Roster ({characters.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('create')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'create'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-900'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Create 5.5e Hero
          </button>
          <button
            type="button"
            onClick={() => setSubTab('import')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'import'
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-900'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            Import D&amp;D Beyond
          </button>
        </div>
      </div>

      {/* SUBTAB 1: ROSTER */}
      {subTab === 'roster' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'All Heroes'],
                ['premade', 'Pre-Made 5.5e'],
                ['custom', 'Custom'],
                ['dndbeyond', 'D&D Beyond'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSourceFilter(val)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  sourceFilter === val
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredCharacters.map((ch) => (
              <div
                key={ch.id}
                className="glass-card flex flex-col justify-between rounded-3xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                          {ch.source === 'premade'
                            ? 'Pre-Made 5.5e'
                            : ch.source === 'dndbeyond'
                              ? 'D&D Beyond'
                              : 'Custom'}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-slate-400">
                          <UserCheck className="h-3.5 w-3.5" />
                          {ch.playerName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setViewingCharacter(ch)}
                        className="mt-1.5 text-left font-display text-lg font-bold text-white transition hover:text-amber-300"
                      >
                        {ch.name}
                      </button>
                      <p className="text-sm text-slate-400">
                        Level {ch.level} {ch.species}{' '}
                        {ch.classes
                          .map((c) => `${c.name}${c.subclass ? ` (${c.subclass})` : ''}`)
                          .join(' / ')}
                      </p>
                    </div>

                    {ch.source !== 'premade' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(ch.id)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-500/10 hover:text-red-400"
                        title="Delete character"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                    <span className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-emerald-300">
                      HP {ch.currentHp}/{ch.maxHp}
                    </span>
                    <span className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sky-300">
                      <Shield className="h-3.5 w-3.5" /> AC {ch.ac}
                    </span>
                    <span className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-300">
                      Speed {ch.speedFt} ft
                    </span>
                    <span className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-amber-300">
                      Init {ch.initiativeBonus >= 0 ? `+${ch.initiativeBonus}` : ch.initiativeBonus}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-6 gap-1.5 text-center text-xs">
                    {(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((k) => {
                      const mod = Math.floor((ch.abilities[k] - 10) / 2);
                      return (
                        <div
                          key={k}
                          className="rounded-xl border border-slate-800 bg-slate-950/70 py-1.5"
                        >
                          <div className="text-[10px] font-bold uppercase text-slate-500">{k}</div>
                          <div className="font-bold text-slate-200">{ch.abilities[k]}</div>
                          <div className="text-[10px] text-amber-400">
                            {mod >= 0 ? `+${mod}` : mod}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {ch.weapons.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {ch.weapons.map((w) => (
                        <span
                          key={w.name}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300"
                        >
                          <Swords className="h-3 w-3 text-amber-400" />
                          {w.name} (+{w.attackBonus}, {w.damageDice})
                          {w.mastery && (
                            <span className="rounded bg-amber-500/20 px-1 text-[10px] font-bold text-amber-300">
                              {w.mastery}
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                    {ch.features
                      .filter((f) => f.actionType === 'bonus_action' || f.actionType === 'reaction')
                      .map((f) => (
                        <span
                          key={f.name}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold ${
                            f.actionType === 'bonus_action'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-violet-500/15 text-violet-300'
                          }`}
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          {f.actionType === 'bonus_action' ? 'BA' : 'RX'}: {f.name}
                        </span>
                      ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setViewingCharacter(ch)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20"
                >
                  <FileText className="h-3.5 w-3.5" />
                  View Full Character Sheet
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 2: CREATE CUSTOM 5.5E CHARACTER */}
      {subTab === 'create' && (
        <form
          onSubmit={handleCreateCustom}
          className="glass-card grid gap-4 rounded-3xl p-6 sm:grid-cols-3"
        >
          <div className="sm:col-span-3">
            <h2 className="font-display text-xl font-bold text-white">Forge New 5.5e Character</h2>
            <p className="text-xs text-slate-400">
              Saved straight to your roster so you can add this hero to any road trip adventure.
            </p>
          </div>

          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Character Name *"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <input
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Player (Driver / Passenger)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <input
            value={species}
            onChange={(e) => setSpecies(e.target.value)}
            placeholder="Species (Human, Elf, Dwarf...)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <input
            value={background}
            onChange={(e) => setBackground(e.target.value)}
            placeholder="2024 Background"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <input
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="Class (Fighter, Wizard, Rogue...)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs text-slate-400">
              Lvl
              <input
                type="number"
                min={1}
                max={20}
                value={level}
                onChange={(e) => setLevel(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400">
              HP
              <input
                type="number"
                min={1}
                value={maxHp}
                onChange={(e) => setMaxHp(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400">
              AC
              <input
                type="number"
                min={5}
                value={ac}
                onChange={(e) => setAc(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-6 gap-2 sm:col-span-3">
            {[
              ['STR', str, setStr],
              ['DEX', dex, setDex],
              ['CON', con, setCon],
              ['INT', intScore, setIntScore],
              ['WIS', wis, setWis],
              ['CHA', cha, setCha],
            ].map(([label, val, setter]) => (
              <label key={String(label)} className="text-center text-xs text-slate-400">
                {String(label)}
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={Number(val)}
                  onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-center text-sm text-white"
                />
              </label>
            ))}
          </div>

          <input
            value={weaponName}
            onChange={(e) => setWeaponName(e.target.value)}
            placeholder="Primary Weapon"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <select
            value={weaponMastery}
            onChange={(e) => setWeaponMastery(e.target.value as WeaponMastery)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          >
            {MASTERY_OPTIONS.map((m) => (
              <option key={m} value={m}>
                5.5e Mastery: {m}
              </option>
            ))}
          </select>
          <input
            value={bonusActionFeature}
            onChange={(e) => setBonusActionFeature(e.target.value)}
            placeholder="Bonus Action Feature (e.g. Second Wind)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />

          <div className="flex justify-end gap-2 sm:col-span-3">
            <button
              type="button"
              onClick={() => setSubTab('roster')}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              {creating ? 'Saving...' : 'Save to Roster'}
            </button>
          </div>
        </form>
      )}

      {/* SUBTAB 3: IMPORT FROM D&D BEYOND */}
      {subTab === 'import' && (
        <div className="glass-card space-y-5 rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
                <Download className="h-5 w-5 text-sky-400" />
                Import Public Sheet from D&amp;DBeyond.com
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Automatically maps ability scores, HP, AC, spells, Bonus Actions, Reactions, and 5.5e Weapon Masteries.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRawJson((v) => !v)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-lantern"
            >
              {showRawJson ? 'Use URL / ID' : 'Paste Raw JSON Instead'}
            </button>
          </div>

          <div className="rounded-2xl border border-sky-500/25 bg-sky-950/20 p-4 text-xs text-sky-100">
            <div className="font-bold text-sky-300">Before importing:</div>
            <ol className="mt-1 list-inside list-decimal space-y-0.5 text-slate-300">
              <li>Open your character on dndbeyond.com → <strong>Character Settings</strong>.</li>
              <li>Set <strong>Character Privacy</strong> to <strong>Public</strong>.</li>
              <li>Paste the character link (or numeric ID) below.</li>
            </ol>
          </div>

          <form onSubmit={handleImportDdb} className="space-y-3">
            {!showRawJson ? (
              <div className="grid gap-3 sm:grid-cols-12">
                <input
                  type="text"
                  required
                  value={ddbUrl}
                  onChange={(e) => setDdbUrl(e.target.value)}
                  placeholder="https://www.dndbeyond.com/characters/123456789 or numeric ID"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 sm:col-span-7"
                />
                <input
                  type="text"
                  value={ddbPlayerName}
                  onChange={(e) => setDdbPlayerName(e.target.value)}
                  placeholder="Car Player (e.g. Driver)"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 sm:col-span-3"
                />
                <button
                  type="submit"
                  disabled={importing}
                  className="rounded-xl bg-lantern px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 sm:col-span-2"
                >
                  {importing ? 'Importing...' : 'Import'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <textarea
                  rows={5}
                  required
                  value={ddbRawJson}
                  onChange={(e) => setDdbRawJson(e.target.value)}
                  placeholder='Paste JSON from character-service.dndbeyond.com/character/v5/character/{id}'
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200"
                />
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={ddbPlayerName}
                    onChange={(e) => setDdbPlayerName(e.target.value)}
                    placeholder="Player Name (optional)"
                    className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-white"
                  />
                  <button
                    type="submit"
                    disabled={importing}
                    className="rounded-xl bg-lantern px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
                  >
                    {importing ? 'Importing...' : 'Parse & Save JSON'}
                  </button>
                </div>
              </div>
            )}

            {importStatus && (
              <div
                className={`rounded-xl border px-4 py-3 text-sm ${
                  importStatus.type === 'ok'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-red-500/40 bg-red-500/10 text-red-200'
                }`}
              >
                {importStatus.text}
              </div>
            )}
          </form>
        </div>
      )}

      {viewingCharacter && (
        <CharacterSheetModal
          character={viewingCharacter}
          onClose={() => setViewingCharacter(null)}
        />
      )}
    </div>
  );
};
