import React from 'react';
import {
  Backpack,
  BookOpen,
  Heart,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import {
  abilityMod,
  SKILL_ABILITY_MAP,
  WEAPON_MASTERY_RULES,
  type AbilityKey,
  type Character55e,
} from '@road-trip-dm/shared';

interface CharacterSheetModalProps {
  character: Character55e;
  onClose: () => void;
}

const ABILITY_LABELS: Record<AbilityKey, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

function fmtMod(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

export const CharacterSheetModal: React.FC<CharacterSheetModalProps> = ({
  character,
  onClose,
}) => {
  const skills = Object.entries(SKILL_ABILITY_MAP);
  const perceptionEntry = skills.find(([name]) => name === 'Perception');
  const perceptionMod = perceptionEntry
    ? abilityMod(character.abilities[perceptionEntry[1]]) +
      (character.skillExpertise.includes('Perception')
        ? character.proficiencyBonus * 2
        : character.skillProficiencies.includes('Perception')
          ? character.proficiencyBonus
          : 0)
    : abilityMod(character.abilities.wis);
  const passivePerception = 10 + perceptionMod;
  const bloodiedThreshold = Math.floor(character.maxHp / 2);

  const bonusActions = character.features.filter((f) => f.actionType === 'bonus_action');
  const reactions = character.features.filter((f) => f.actionType === 'reaction');
  const otherFeatures = character.features.filter(
    (f) => f.actionType === 'action' || f.actionType === 'passive',
  );

  const slotEntries = Object.entries(character.spellSlots || {});

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="glass-card relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-amber-500/30 p-5 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-300">
                {character.source === 'premade'
                  ? 'Pre-Made 5.5e'
                  : character.source === 'dndbeyond'
                    ? `D&D Beyond${character.dndBeyondId ? ` #${character.dndBeyondId}` : ''}`
                    : 'Custom 5.5e'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                {character.playerName}
              </span>
              {character.heroicInspiration && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" /> Heroic Inspiration
                </span>
              )}
            </div>

            <h2 className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
              {character.name}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Level {character.level} {character.species} •{' '}
              {character.classes
                .map((c) => `${c.name}${c.subclass ? ` (${c.subclass})` : ''} ${c.level}`)
                .join(' / ')}{' '}
              • Background: <span className="text-slate-100">{character.background}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-slate-700 bg-slate-900 p-2.5 text-slate-300 hover:border-amber-400 hover:text-white"
            aria-label="Close character sheet"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Combat Vitals */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-6">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-emerald-300">
              <Heart className="h-3.5 w-3.5" /> Hit Points
            </div>
            <div className="mt-1 text-xl font-extrabold text-white">
              {character.currentHp} / {character.maxHp}
            </div>
            <div className="text-[10px] text-slate-400">
              {character.tempHp > 0 ? `+${character.tempHp} Temp • ` : ''}Bloodied ≤{bloodiedThreshold}
            </div>
          </div>

          <div className="rounded-2xl border border-sky-500/30 bg-sky-950/20 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-sky-300">
              <Shield className="h-3.5 w-3.5" /> Armor Class
            </div>
            <div className="mt-1 text-xl font-extrabold text-white">{character.ac}</div>
            <div className="text-[10px] text-slate-400">Defense</div>
          </div>

          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-3 text-center">
            <div className="text-[11px] font-bold uppercase text-amber-300">Initiative</div>
            <div className="mt-1 text-xl font-extrabold text-white">
              {fmtMod(character.initiativeBonus)}
            </div>
            <div className="text-[10px] text-slate-400">Turn Order</div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-center">
            <div className="text-[11px] font-bold uppercase text-slate-400">Speed</div>
            <div className="mt-1 text-xl font-extrabold text-white">{character.speedFt} ft</div>
            <div className="text-[10px] text-slate-500">Walking</div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-center">
            <div className="text-[11px] font-bold uppercase text-slate-400">Prof. Bonus</div>
            <div className="mt-1 text-xl font-extrabold text-amber-300">
              {fmtMod(character.proficiencyBonus)}
            </div>
            <div className="text-[10px] text-slate-500">Level {character.level}</div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-center">
            <div className="text-[11px] font-bold uppercase text-slate-400">Passive Perc.</div>
            <div className="mt-1 text-xl font-extrabold text-white">{passivePerception}</div>
            <div className="text-[10px] text-slate-500">Awareness</div>
          </div>
        </div>

        {/* Core Abilities + Saving Throws */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Ability Scores &amp; Saving Throws
              </h3>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
                {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((key) => {
                  const score = character.abilities[key];
                  const mod = abilityMod(score);
                  const isSaveProf = character.savingThrowProficiencies.includes(key);
                  const saveMod = mod + (isSaveProf ? character.proficiencyBonus : 0);
                  return (
                    <div
                      key={key}
                      className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-slate-400">
                          {ABILITY_LABELS[key]}
                        </span>
                        <span className="text-xs font-bold text-slate-500">{score}</span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="text-xl font-extrabold text-white">{fmtMod(mod)}</span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                            isSaveProf
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-900 text-slate-400'
                          }`}
                        >
                          Save {fmtMod(saveMod)}
                          {isSaveProf ? ' •' : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 18 Skills */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Skills (• Prof, ★ Expertise)
                </h3>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-1">
                {skills.map(([skillName, ab]) => {
                  const isExpert = character.skillExpertise.some(
                    (s) => s.toLowerCase() === skillName.toLowerCase(),
                  );
                  const isProf = character.skillProficiencies.some(
                    (s) => s.toLowerCase() === skillName.toLowerCase(),
                  );
                  const total =
                    abilityMod(character.abilities[ab]) +
                    (isExpert
                      ? character.proficiencyBonus * 2
                      : isProf
                        ? character.proficiencyBonus
                        : 0);

                  return (
                    <div
                      key={skillName}
                      className="flex items-center justify-between rounded-lg px-2 py-1 text-xs odd:bg-slate-900/40"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={
                            isExpert
                              ? 'text-amber-400'
                              : isProf
                                ? 'text-emerald-400'
                                : 'text-slate-600'
                          }
                        >
                          {isExpert ? '★' : isProf ? '•' : '○'}
                        </span>
                        <span className={isProf || isExpert ? 'font-semibold text-white' : 'text-slate-400'}>
                          {skillName}
                        </span>
                        <span className="text-[10px] uppercase text-slate-500">({ab})</span>
                      </div>
                      <span
                        className={`font-mono font-bold ${
                          isExpert
                            ? 'text-amber-300'
                            : isProf
                              ? 'text-emerald-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {fmtMod(total)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Weapons, Turn Economy Features, Spells, Inventory */}
          <div className="space-y-5 lg:col-span-7">
            {/* Weapons & 2024 Mastery */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Swords className="h-4 w-4" />
                Weapons &amp; 2024 Weapon Mastery
              </h3>
              {character.weapons.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No weapons listed.</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {character.weapons.map((w) => (
                    <div
                      key={w.name}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-white">{w.name}</div>
                        <div className="flex items-center gap-2 text-xs font-bold">
                          <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                            {fmtMod(w.attackBonus)} to hit
                          </span>
                          <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-amber-200">
                            {w.damageDice} {w.damageType}
                          </span>
                          {w.rangeFt && (
                            <span className="text-slate-400">{w.rangeFt} ft</span>
                          )}
                        </div>
                      </div>
                      {w.properties.length > 0 && (
                        <div className="mt-1 text-[11px] text-slate-400">
                          Properties: {w.properties.join(', ')}
                        </div>
                      )}
                      {w.mastery && (
                        <div className="mt-1.5 rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                          <strong>Mastery — {w.mastery}:</strong> {WEAPON_MASTERY_RULES[w.mastery]}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Turn Economy Features (Bonus Actions, Reactions, Other) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Zap className="h-4 w-4" />
                Features &amp; Turn Economy
              </h3>

              <div className="mt-3 space-y-3">
                {bonusActions.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold uppercase text-amber-300">
                      Bonus Actions
                    </div>
                    <div className="mt-1.5 space-y-1.5">
                      {bonusActions.map((f) => (
                        <div
                          key={f.name}
                          className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between font-bold text-amber-200">
                            <span>{f.name}</span>
                            {f.usesPerRest && (
                              <span className="text-[10px] text-amber-300">
                                {f.usesRemaining ?? f.usesPerRest}/{f.usesPerRest} ({f.restType || 'rest'})
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-300">{f.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {reactions.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold uppercase text-violet-300">
                      Reactions
                    </div>
                    <div className="mt-1.5 space-y-1.5">
                      {reactions.map((f) => (
                        <div
                          key={f.name}
                          className="rounded-xl border border-violet-500/20 bg-violet-500/5 px-3 py-2 text-xs"
                        >
                          <div className="font-bold text-violet-200">{f.name}</div>
                          <p className="mt-0.5 text-slate-300">{f.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {otherFeatures.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-400">
                      Actions &amp; Traits
                    </div>
                    <div className="mt-1.5 space-y-1.5">
                      {otherFeatures.map((f) => (
                        <div
                          key={f.name}
                          className="rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between font-bold text-slate-100">
                            <span>{f.name}</span>
                            {f.usesPerRest && (
                              <span className="text-[10px] text-slate-400">
                                {f.usesRemaining ?? f.usesPerRest}/{f.usesPerRest} ({f.restType || 'rest'})
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-400">{f.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Spells & Spell Slots */}
            {(character.spells.length > 0 || slotEntries.length > 0) && (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                  <BookOpen className="h-4 w-4" />
                  Spellcasting &amp; Slots
                </h3>

                {slotEntries.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {slotEntries.map(([lvl, slot]) => (
                      <span
                        key={lvl}
                        className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-200"
                      >
                        Level {lvl}: {slot.max - slot.used}/{slot.max} slots
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 space-y-1.5">
                  {character.spells.map((s) => (
                    <div
                      key={s.name}
                      className="rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-white">
                          {s.name}{' '}
                          <span className="font-normal text-sky-300">
                            ({s.level === 0 ? 'Cantrip' : `Level ${s.level}`})
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                            {s.castingTime.replace('_', ' ')}
                          </span>
                          {s.concentration && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300">
                              Concentration
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-0.5 text-slate-400">{s.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Inventory & Notes */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Backpack className="h-4 w-4 text-amber-300" />
                  Equipment &amp; Potions
                </h3>
                {character.inventory.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No inventory items.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {character.inventory.map((item) => (
                      <li
                        key={item.name}
                        className="flex items-center justify-between rounded-lg bg-slate-900/60 px-2.5 py-1.5"
                      >
                        <span className="text-slate-200">
                          {item.name} {item.quantity > 1 ? `×${item.quantity}` : ''}
                        </span>
                        {item.bonusActionUsable && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            Bonus Action
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  DM &amp; Player Notes
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {character.notes || 'No extra notes recorded for this character.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
