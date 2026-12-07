import crypto from 'node:crypto';
import {
  abilityMod,
  formatRollForSpeech,
  rollD20Test,
  rollDice,
  SKILL_ABILITY_MAP,
  STARTER_ADVENTURES,
  WEAPON_MASTERY_RULES,
  type AbilityKey,
  type AppSettings,
  type Campaign,
  type Character55e,
  type Combatant,
  type DiceRollRecord,
  type EnemyTemplate,
  type PendingReaction,
  type TranscriptMessage,
} from '@road-trip-dm/shared';
import { normalizeGeminiModel } from './db.js';
import {
  advanceTurn,
  applyHpChange,
  checkCombatResolution,
  consumeEconomy,
  createEmptyCombatState,
  detectAvailableReactions,
  getActiveCombatant,
  getSkillModifier,
  getUnusedEconomyDetails,
  startCombat,
  type UnusedEconomyDetails,
} from './combatEngine.js';

export interface DmAction {
  type:
    | 'start_combat'
    | 'roll_check'
    | 'roll_attack'
    | 'roll_saving_throw'
    | 'consume_economy'
    | 'hp_change'
    | 'prompt_reaction'
    | 'advance_turn'
    | 'end_combat';
  enemies?: EnemyTemplate[];
  surprisedNames?: string[];
  characterName?: string;
  attackerName?: string;
  targetName?: string;
  combatantName?: string;
  weaponName?: string;
  skill?: string;
  ability?: AbilityKey;
  label?: string;
  dc?: number;
  advantage?: 'advantage' | 'disadvantage' | 'normal';
  action?: boolean;
  bonusAction?: boolean;
  movementFt?: number;
  reaction?: boolean;
  delta?: number;
  triggerType?: 'leaves_reach' | 'attack_hit' | 'spell_cast' | 'damage_taken';
  actorName?: string;
  attackTotal?: number;
  damage?: number;
}

export interface DmTurnResult {
  message: TranscriptMessage;
  extraMessages: TranscriptMessage[];
  campaign: Campaign;
  rolls: DiceRollRecord[];
  unusedEconomy: UnusedEconomyDetails | null;
  pendingReaction: PendingReaction | null;
}

function makeMessage(
  campaignId: string,
  role: TranscriptMessage['role'],
  speakerName: string,
  content: string,
  rolls?: DiceRollRecord[],
  unusedEconomyHint?: string,
): TranscriptMessage {
  return {
    id: crypto.randomUUID(),
    campaignId,
    role,
    speakerName,
    content,
    rolls: rolls && rolls.length > 0 ? rolls : undefined,
    unusedEconomyHint,
    createdAt: new Date().toISOString(),
  };
}

function findCharacterByName(party: Character55e[], name?: string): Character55e | undefined {
  if (!name) return undefined;
  const lower = name.trim().toLowerCase();
  return (
    party.find((c) => c.name.toLowerCase() === lower) ??
    party.find((c) => c.name.toLowerCase().includes(lower)) ??
    party.find((c) => c.playerName.toLowerCase() === lower)
  );
}

function findCombatantByName(combatants: Combatant[], name?: string): Combatant | undefined {
  if (!name) return undefined;
  const lower = name.trim().toLowerCase();
  return (
    combatants.find((c) => c.name.toLowerCase() === lower) ??
    combatants.find((c) => c.name.toLowerCase().includes(lower))
  );
}

function extractManualNaturalRoll(text: string): number | undefined {
  const match =
    /(?:i\s+rolled|rolled|natural|nat|my\s+roll\s+is|got\s+a)\s+(\d{1,2})\b/i.exec(text) ??
    /^\s*(\d{1,2})\s*$/i.exec(text);
  if (!match?.[1]) return undefined;
  const num = Number(match[1]);
  if (num >= 1 && num <= 20) return num;
  return undefined;
}

function isEndTurnPhrase(text: string): boolean {
  const lower = text.toLowerCase().trim();
  return /\b(end turn|end my turn|that'?s my turn|i'?m done|done with my turn|skip bonus action|no bonus action|pass my turn|nothing else)\b/.test(
    lower,
  );
}

function buildSystemPrompt(
  campaign: Campaign,
  party: Character55e[],
  settings: AppSettings,
): string {
  const partySummary = party.map((c) => ({
    name: c.name,
    playerName: c.playerName,
    class: c.classes.map((cl) => `${cl.name} ${cl.level}`).join('/'),
    hp: `${c.currentHp}/${c.maxHp}`,
    ac: c.ac,
    speedFt: c.speedFt,
    abilities: c.abilities,
    weapons: c.weapons.map((w) => `${w.name} (+${w.attackBonus}, ${w.damageDice}, Mastery: ${w.mastery ?? 'None'})`),
    bonusActions: c.features.filter((f) => f.actionType === 'bonus_action').map((f) => f.name),
    reactions: c.features.filter((f) => f.actionType === 'reaction').map((f) => f.name),
    potions: c.inventory.filter((i) => i.bonusActionUsable && i.quantity > 0).map((i) => `${i.name} x${i.quantity}`),
    spells: c.spells.map((s) => `${s.name} (L${s.level}, ${s.castingTime})`),
  }));

  return `You are Road Trip DM, a crisp, engaging Dungeon Master running D&D 5.5e (2024 Revised Rules) completely hands-free for players in a car.

CRITICAL RULES:
1. NEVER assume player actions, movement, or decisions. Describe the situation and ask the specific player what they do.
2. ALL DICE ROLLS are executed by the server via your "actions" array. NEVER invent or state random die results before the server rolls them!
   ${settings.manualRollOverride ? 'Manual roll override is ON: if a player states a natural d20 roll number, honor it; otherwise emit roll actions.' : 'App auto-rolls all dice by default.'}
3. D&D 5.5e (2024) RULES:
   - Surprise grants Disadvantage on Initiative rolls (no skipped turn).
   - Drinking/administering a Potion of Healing is a Bonus Action.
   - Weapon Masteries: Sap (disadvantage on target next attack), Vex (advantage on next attack vs target), Slow (-10 ft speed), Push (10 ft), Graze (ability mod damage on miss), Nick (off-hand light attack as part of Attack action), Cleave, Topple.
   - Bloodied = <= 50% max HP.
4. TURN ECONOMY DISCIPLINE:
   - In combat, track Action, Bonus Action, Movement (${30} ft default), and Reaction.
   - After a player takes an Action, DO NOT emit "advance_turn" if they still have an unused Bonus Action or Movement—unless they explicitly say they end their turn! Instead, remind them what Bonus Actions or Movement they have left.
   - When an enemy hits a Wizard with Shield, or moves out of melee reach, emit "prompt_reaction" and pause for the player's Reaction choice.
5. VOICE-FIRST BREVITY: Keep "spokenText" to 2–4 vivid, easy-to-hear sentences. No markdown, asterisks, or bullet lists in spokenText.

CURRENT STATE:
- Campaign: ${campaign.title} (${campaign.tone})
- Location: ${campaign.location}
- Scene: ${campaign.currentScene}
- Party: ${JSON.stringify(partySummary)}
- Combat: ${JSON.stringify(campaign.combat)}

Respond ONLY with valid JSON matching:
{
  "spokenText": "string",
  "sceneUpdate": "optional string",
  "locationUpdate": "optional string",
  "questLogAdd": "optional string",
  "actions": [ ... ]
}`;
}

async function fetchLlmWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  label: string,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiJson(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ spokenText: string; sceneUpdate?: string; locationUpdate?: string; questLogAdd?: string; actions?: DmAction[] }> {
  const activeModel = normalizeGeminiModel(model);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const generationConfig: Record<string, unknown> = {
    responseMimeType: 'application/json',
  };
  if (!activeModel.includes('3.5-flash-lite')) {
    generationConfig.temperature = 0.7;
  }

  const res = await fetchLlmWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig,
      }),
    },
    20_000,
    `Gemini API (${activeModel})`,
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const json = (await res.json()) as any;
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned an empty response.');
  return JSON.parse(text);
}

async function callOpenAiJson(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ spokenText: string; sceneUpdate?: string; locationUpdate?: string; questLogAdd?: string; actions?: DmAction[] }> {
  const res = await fetchLlmWithTimeout(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        temperature: 0.7,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    },
    20_000,
    `OpenAI API (${model})`,
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const json = (await res.json()) as any;
  const text = json?.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI returned an empty response.');
  return JSON.parse(text);
}

function executeDmActions(
  campaign: Campaign,
  party: Character55e[],
  actions: DmAction[],
  manualRollValue?: number,
): {
  campaign: Campaign;
  rolls: DiceRollRecord[];
  combatEnded: boolean;
  turnAdvanced: boolean;
  eventsSummary: string[];
} {
  let nextCampaign = { ...campaign, combat: { ...campaign.combat } };
  const rolls: DiceRollRecord[] = [];
  const eventsSummary: string[] = [];
  let combatEnded = false;
  let turnAdvanced = false;

  for (const act of actions) {
    if (act.type === 'start_combat' && !nextCampaign.combat.active) {
      const enemies: EnemyTemplate[] =
        act.enemies && act.enemies.length > 0
          ? act.enemies
          : [
              {
                name: 'Goblin Raider',
                maxHp: 10,
                ac: 15,
                speedFt: 30,
                initiativeBonus: 2,
                attackBonus: 4,
                damageDice: '1d6+2',
              },
            ];
      const started = startCombat(party, enemies, { surprisedNames: act.surprisedNames });
      nextCampaign = { ...nextCampaign, combat: started.combat };
      rolls.push(...started.rolls);
      eventsSummary.push(started.announcement);
    } else if (act.type === 'roll_check') {
      const ch = findCharacterByName(party, act.characterName) ?? party[0];
      if (!ch) continue;
      const skill = act.skill ?? 'Perception';
      const mod = act.ability
        ? abilityMod(ch.abilities[act.ability])
        : getSkillModifier(ch, skill, SKILL_ABILITY_MAP);
      const roll = rollD20Test(ch.name, act.label ?? `${skill} Check`, mod, {
        advantage: act.advantage ?? 'normal',
        manualNaturalRoll: manualRollValue,
      });
      rolls.push(roll);
      const outcome =
        typeof act.dc === 'number'
          ? roll.total >= act.dc
            ? `succeeded (vs DC ${act.dc})`
            : `missed (vs DC ${act.dc})`
          : '';
      eventsSummary.push(`${formatRollForSpeech(roll)} ${outcome}`.trim());
    } else if (act.type === 'roll_saving_throw') {
      const ch = findCharacterByName(party, act.characterName) ?? party[0];
      if (!ch) continue;
      const ab = act.ability ?? 'con';
      const isProf = ch.savingThrowProficiencies.includes(ab);
      const mod = abilityMod(ch.abilities[ab]) + (isProf ? ch.proficiencyBonus : 0);
      const roll = rollD20Test(ch.name, act.label ?? `${ab.toUpperCase()} Save`, mod, {
        advantage: act.advantage ?? 'normal',
        manualNaturalRoll: manualRollValue,
      });
      rolls.push(roll);
      const outcome =
        typeof act.dc === 'number'
          ? roll.total >= act.dc
            ? `succeeded (vs DC ${act.dc})`
            : `failed (vs DC ${act.dc})`
          : '';
      eventsSummary.push(`${formatRollForSpeech(roll)} ${outcome}`.trim());
    } else if (act.type === 'roll_attack') {
      const attackerChar = findCharacterByName(party, act.attackerName);
      const target =
        findCombatantByName(nextCampaign.combat.combatants, act.targetName) ??
        nextCampaign.combat.combatants.find((c) => !c.isPlayer && c.currentHp > 0);
      const attackerCombatant = findCombatantByName(
        nextCampaign.combat.combatants,
        attackerChar?.name ?? act.attackerName,
      );

      if (attackerChar) {
        const weapon =
          attackerChar.weapons.find((w) =>
            act.weaponName ? w.name.toLowerCase().includes(act.weaponName.toLowerCase()) : true,
          ) ?? attackerChar.weapons[0];
        const atkBonus = weapon?.attackBonus ?? 4;
        const atkRoll = rollD20Test(attackerChar.name, `${weapon?.name ?? 'Attack'} Attack`, atkBonus, {
          advantage: act.advantage ?? 'normal',
          manualNaturalRoll: manualRollValue,
        });
        rolls.push(atkRoll);

        if (attackerCombatant) {
          nextCampaign.combat = consumeEconomy(nextCampaign.combat, attackerCombatant.id, {
            action: true,
          });
        }

        const targetAc = target?.ac ?? 13;
        const isHit = atkRoll.isCritical || (!atkRoll.isFumble && atkRoll.total >= targetAc);

        if (isHit) {
          const dmgRoll = rollDice(weapon?.damageDice ?? '1d8+3', {
            rollerName: attackerChar.name,
            label: `${weapon?.name ?? 'Weapon'} Damage`,
            critical: atkRoll.isCritical,
          });
          rolls.push(dmgRoll);

          if (target) {
            const hpRes = applyHpChange(nextCampaign.combat, target.id, -dmgRoll.total);
            nextCampaign.combat = hpRes.combat;
            const statusBits: string[] = [];
            if (hpRes.newlyBloodied) statusBits.push(`${target.name} is now Bloodied!`);
            if (hpRes.newlyDefeated) statusBits.push(`${target.name} is defeated!`);
            const masteryText = weapon?.mastery
              ? ` ${weapon.mastery} mastery triggers: ${WEAPON_MASTERY_RULES[weapon.mastery]}`
              : '';
            eventsSummary.push(
              `${attackerChar.name} hits ${target.name} (${atkRoll.total} vs AC ${targetAc}) for ${dmgRoll.total} ${weapon?.damageType ?? ''} damage!${masteryText} ${statusBits.join(' ')}`.trim(),
            );
          } else {
            eventsSummary.push(
              `${attackerChar.name} rolls ${atkRoll.total} to hit and deals ${dmgRoll.total} damage!`,
            );
          }
        } else {
          // Check Graze mastery!
          if (weapon?.mastery === 'Graze' && target) {
            const grazeDmg = Math.max(1, abilityMod(attackerChar.abilities.str));
            const hpRes = applyHpChange(nextCampaign.combat, target.id, -grazeDmg);
            nextCampaign.combat = hpRes.combat;
            eventsSummary.push(
              `${attackerChar.name} misses (${atkRoll.total} vs AC ${targetAc}), but Graze still deals ${grazeDmg} damage to ${target.name}!`,
            );
          } else {
            eventsSummary.push(`${attackerChar.name} misses (${atkRoll.total} vs AC ${targetAc}).`);
          }
        }
      }
    } else if (act.type === 'consume_economy') {
      const comb =
        findCombatantByName(nextCampaign.combat.combatants, act.combatantName) ??
        getActiveCombatant(nextCampaign.combat);
      if (comb) {
        nextCampaign.combat = consumeEconomy(nextCampaign.combat, comb.id, {
          action: act.action,
          bonusAction: act.bonusAction,
          movementFt: act.movementFt,
          reaction: act.reaction,
        });
      }
    } else if (act.type === 'hp_change' && typeof act.delta === 'number') {
      const target = findCombatantByName(nextCampaign.combat.combatants, act.targetName);
      if (target) {
        const res = applyHpChange(nextCampaign.combat, target.id, act.delta);
        nextCampaign.combat = res.combat;
      }
    } else if (act.type === 'prompt_reaction' && nextCampaign.combat.active) {
      const target = findCombatantByName(nextCampaign.combat.combatants, act.targetName);
      const pending = detectAvailableReactions(nextCampaign.combat, party, {
        type: act.triggerType ?? 'attack_hit',
        targetCombatantId: target?.id,
        actorName: act.actorName ?? 'Enemy',
        attackTotal: act.attackTotal,
        damage: act.damage,
      });
      if (pending) {
        nextCampaign.combat = { ...nextCampaign.combat, pendingReaction: pending };
      }
    } else if (act.type === 'advance_turn' && nextCampaign.combat.active) {
      nextCampaign.combat = advanceTurn(nextCampaign.combat);
      turnAdvanced = true;
    } else if (act.type === 'end_combat' && nextCampaign.combat.active) {
      nextCampaign.combat = createEmptyCombatState();
      combatEnded = true;
    }
  }

  const resolution = checkCombatResolution(nextCampaign.combat);
  if (resolution.enemiesAllDefeated && nextCampaign.combat.active) {
    nextCampaign.combat = createEmptyCombatState();
    combatEnded = true;
    eventsSummary.push('All enemies are defeated! Combat ends.');
  }

  return { campaign: nextCampaign, rolls, combatEnded, turnAdvanced, eventsSummary };
}

function runEnemyTurnsUntilPlayerOrReaction(
  campaign: Campaign,
  party: Character55e[],
): {
  campaign: Campaign;
  messages: TranscriptMessage[];
  rolls: DiceRollRecord[];
  pendingReaction: PendingReaction | null;
} {
  let current = { ...campaign, combat: { ...campaign.combat } };
  const messages: TranscriptMessage[] = [];
  const allRolls: DiceRollRecord[] = [];

  for (let guard = 0; guard < 12; guard += 1) {
    if (!current.combat.active || current.combat.pendingReaction) break;
    const active = getActiveCombatant(current.combat);
    if (!active || active.isPlayer) break;

    if (active.currentHp <= 0) {
      current.combat = advanceTurn(current.combat);
      continue;
    }

    const livingPlayers = current.combat.combatants.filter((c) => c.isPlayer && c.currentHp > 0);
    if (livingPlayers.length === 0) {
      messages.push(
        makeMessage(
          current.id,
          'dm',
          'Road Trip DM',
          'The party has fallen unconscious! Combat pauses—let me know if you want to roll Death Saves or retry the encounter.',
        ),
      );
      break;
    }

    const target = livingPlayers[Math.floor(Math.random() * livingPlayers.length)];
    const atkBonus = active.attackBonus ?? 4;
    const atkRoll = rollD20Test(active.name, `Attack vs ${target.name}`, atkBonus);
    allRolls.push(atkRoll);

    const hits = atkRoll.isCritical || (!atkRoll.isFumble && atkRoll.total >= target.ac);
    if (hits) {
      const dmgRoll = rollDice(active.damageDice ?? '1d6+2', {
        rollerName: active.name,
        label: `Damage vs ${target.name}`,
        critical: atkRoll.isCritical,
      });
      allRolls.push(dmgRoll);

      // Check if target has a Reaction like Shield or Absorb Elements BEFORE finalizing HP!
      const pending = detectAvailableReactions(current.combat, party, {
        type: 'attack_hit',
        targetCombatantId: target.id,
        actorName: active.name,
        attackTotal: atkRoll.total,
        damage: dmgRoll.total,
      });

      if (pending) {
        current.combat = { ...current.combat, pendingReaction: pending };
        const rxList = pending.availableReactions.join(' or ');
        messages.push(
          makeMessage(
            current.id,
            'dm',
            'Road Trip DM',
            `${active.name} attacks ${target.name} and rolls ${atkRoll.total} against AC ${target.ac}, threatening ${dmgRoll.total} damage! ${target.name}, you have your Reaction available (${rxList}). Do you want to use it?`,
            [atkRoll, dmgRoll],
          ),
        );
        return { campaign: current, messages, rolls: allRolls, pendingReaction: pending };
      }

      const hpRes = applyHpChange(current.combat, target.id, -dmgRoll.total);
      current.combat = hpRes.combat;
      const extra = hpRes.newlyBloodied
        ? ` ${target.name} is now Bloodied!`
        : hpRes.newlyDefeated
          ? ` ${target.name} drops to 0 HP!`
          : '';
      messages.push(
        makeMessage(
          current.id,
          'dm',
          'Road Trip DM',
          `${active.name} strikes ${target.name} (${atkRoll.total} vs AC ${target.ac}) for ${dmgRoll.total} damage!${extra}`,
          [atkRoll, dmgRoll],
        ),
      );
    } else {
      messages.push(
        makeMessage(
          current.id,
          'dm',
          'Road Trip DM',
          `${active.name} lunges at ${target.name} with a ${atkRoll.total}, missing AC ${target.ac}.`,
          [atkRoll],
        ),
      );
    }

    current.combat = advanceTurn(current.combat);
  }

  const nextActive = getActiveCombatant(current.combat);
  if (current.combat.active && nextActive?.isPlayer && !current.combat.pendingReaction) {
    messages.push(
      makeMessage(
        current.id,
        'dm',
        'Road Trip DM',
        `Round ${current.combat.round}: ${nextActive.name} (${nextActive.playerName || 'Player'}), it is your turn (${nextActive.currentHp}/${nextActive.maxHp} HP). What do you do?`,
      ),
    );
  }

  return {
    campaign: current,
    messages,
    rolls: allRolls,
    pendingReaction: current.combat.pendingReaction ?? null,
  };
}

function runDemoDmTurn(
  campaign: Campaign,
  party: Character55e[],
  speakerName: string | undefined,
  utterance: string,
  manualRollValue?: number,
): {
  spokenText: string;
  actions: DmAction[];
  locationUpdate?: string;
  sceneUpdate?: string;
} {
  const lower = utterance.toLowerCase();
  const adventure = STARTER_ADVENTURES.find((a) => a.id === campaign.adventureId);

  if (campaign.combat.active) {
    const active = getActiveCombatant(campaign.combat);
    const activeChar =
      party.find((c) => c.id === active?.characterId) ??
      findCharacterByName(party, speakerName) ??
      party[0];

    if (!activeChar || !active) {
      return { spokenText: 'Combat is active. Tell me which character acts next!', actions: [] };
    }

    // 1. Explicit end turn
    if (isEndTurnPhrase(lower)) {
      return {
        spokenText: `${activeChar.name} wraps up their turn.`,
        actions: [{ type: 'advance_turn' }],
      };
    }

    // 2. Drink Potion of Healing (Bonus Action in 2024!)
    if (/\b(potion|drink|heal myself)\b/.test(lower)) {
      const healRoll = rollDice('2d4+2', { rollerName: activeChar.name, label: 'Potion of Healing' });
      const newHp = Math.min(active.maxHp, active.currentHp + healRoll.total);
      return {
        spokenText: `${activeChar.name} uses a Bonus Action to drink a Potion of Healing, recovering ${healRoll.total} HP (now ${newHp}/${active.maxHp} HP)!`,
        actions: [
          { type: 'hp_change', targetName: active.name, delta: healRoll.total },
          { type: 'consume_economy', combatantName: active.name, bonusAction: true },
        ],
      };
    }

    // 3. Second Wind / Healing Word / Hunter's Mark / Misty Step / Cunning Action (Bonus Actions)
    if (/\b(second wind|healing word|hunter'?s mark|misty step|cunning action|dash|disengage|hide)\b/.test(lower)) {
      if (/\bsecond wind\b/.test(lower)) {
        const heal = rollDice('1d10+3', { rollerName: activeChar.name, label: 'Second Wind' });
        return {
          spokenText: `${activeChar.name} uses Second Wind as a Bonus Action and recovers ${heal.total} HP!`,
          actions: [
            { type: 'hp_change', targetName: active.name, delta: heal.total },
            { type: 'consume_economy', combatantName: active.name, bonusAction: true },
          ],
        };
      }
      if (/\bhealing word\b/.test(lower)) {
        const heal = rollDice('2d4+6', { rollerName: activeChar.name, label: 'Healing Word' });
        const ally =
          party.find((p) => lower.includes(p.name.toLowerCase().split(' ')[0])) ?? activeChar;
        return {
          spokenText: `${activeChar.name} casts Healing Word as a Bonus Action on ${ally.name}, restoring ${heal.total} HP!`,
          actions: [
            { type: 'hp_change', targetName: ally.name, delta: heal.total },
            { type: 'consume_economy', combatantName: active.name, bonusAction: true },
          ],
        };
      }
      if (/\b(cunning action|disengage|hide|misty step)\b/.test(lower)) {
        return {
          spokenText: `${activeChar.name} maneuvers swiftly using ${/\bmisty step\b/.test(lower) ? 'Misty Step' : 'Cunning Action'} as a Bonus Action!`,
          actions: [
            {
              type: 'consume_economy',
              combatantName: active.name,
              bonusAction: true,
              movementFt: 15,
            },
          ],
        };
      }
    }

    // 4. Movement declaration
    if (/\b(move|step back|close in|approach|run|walk)\b/.test(lower) && !/\battack|strike|slash|shoot|fire|cast\b/.test(lower)) {
      const ftMatch = /(\d+)\s*(?:ft|feet)/i.exec(lower);
      const moveFt = ftMatch ? Math.min(active.turnEconomy.movementRemainingFt, Number(ftMatch[1])) : 15;
      return {
        spokenText: `${activeChar.name} moves ${moveFt} feet across the battlefield.`,
        actions: [{ type: 'consume_economy', combatantName: active.name, movementFt: moveFt }],
      };
    }

    // 5. Spell or Weapon Attack
    const livingEnemy =
      campaign.combat.combatants.find((c) => !c.isPlayer && c.currentHp > 0 && lower.includes(c.name.toLowerCase())) ??
      campaign.combat.combatants.find((c) => !c.isPlayer && c.currentHp > 0);

    if (/\b(fire bolt|magic missile|sacred flame|guiding bolt|burning hands|cast)\b/.test(lower)) {
      if (/\bmagic missile\b/.test(lower) && livingEnemy) {
        const dmg = rollDice('3d4+3', { rollerName: activeChar.name, label: 'Magic Missile' });
        return {
          spokenText: `${activeChar.name} unleashes three unerring darts of force into ${livingEnemy.name} for ${dmg.total} Force damage!`,
          actions: [
            { type: 'hp_change', targetName: livingEnemy.name, delta: -dmg.total },
            { type: 'consume_economy', combatantName: active.name, action: true },
          ],
        };
      }
      const chosenWeapon = activeChar.weapons[0];
      return {
        spokenText: `${activeChar.name} casts an offensive spell toward ${livingEnemy?.name ?? 'the enemy'}!`,
        actions: [
          {
            type: 'roll_attack',
            attackerName: activeChar.name,
            targetName: livingEnemy?.name,
            weaponName: chosenWeapon?.name,
          },
        ],
      };
    }

    const matchedWeapon =
      activeChar.weapons.find((w) => lower.includes(w.name.toLowerCase())) ?? activeChar.weapons[0];
    if (livingEnemy && matchedWeapon) {
      return {
        spokenText: `${activeChar.name} engages ${livingEnemy.name} with ${matchedWeapon.name}!`,
        actions: [
          {
            type: 'roll_attack',
            attackerName: activeChar.name,
            targetName: livingEnemy.name,
            weaponName: matchedWeapon.name,
            advantage: /\badvantage\b/.test(lower)
              ? 'advantage'
              : /\bdisadvantage\b/.test(lower)
                ? 'disadvantage'
                : 'normal',
          },
        ],
      };
    }
  }

  // Out of combat!
  const actingChar = findCharacterByName(party, speakerName) ?? party[0];

  // Check if utterance triggers encounter combat
  const matchedEncounter = adventure?.encounters.find((enc) =>
    enc.triggerKeywords.some((kw) => lower.includes(kw)),
  );
  if (matchedEncounter || /\b(attack|ambush|fight|charge|shoot|draw weapons|initiative)\b/.test(lower)) {
    const enemies = matchedEncounter?.enemies ?? [
      {
        name: 'Roadside Bandit',
        maxHp: 11,
        ac: 14,
        speedFt: 30,
        initiativeBonus: 2,
        attackBonus: 4,
        damageDice: '1d6+2',
      },
      {
        name: 'Bandit Scout',
        maxHp: 9,
        ac: 13,
        speedFt: 30,
        initiativeBonus: 3,
        attackBonus: 4,
        damageDice: '1d6+2',
      },
    ];
    const intro =
      matchedEncounter?.introNarration ??
      'Steel rings out as hostiles spring from cover! Everyone, roll Initiative!';
    return {
      spokenText: intro,
      actions: [{ type: 'start_combat', enemies }],
    };
  }

  if (/\b(look|search|inspect|listen|perception|check|spot|notice)\b/.test(lower) && actingChar) {
    return {
      spokenText: `${actingChar.name} scans the area carefully for hidden threats or clues.`,
      actions: [
        {
          type: 'roll_check',
          characterName: actingChar.name,
          skill: 'Perception',
          label: 'Perception Check',
          dc: 13,
        },
      ],
    };
  }

  if (/\b(sneak|stealth|hide|creep|quiet)\b/.test(lower) && actingChar) {
    return {
      spokenText: `${actingChar.name} moves silently, keeping to the shadows.`,
      actions: [
        {
          type: 'roll_check',
          characterName: actingChar.name,
          skill: 'Stealth',
          label: 'Stealth Check',
          dc: 12,
        },
      ],
    };
  }

  if (/\b(talk|ask|persuade|negotiate|intimidate|hail|call out)\b/.test(lower) && actingChar) {
    const skill = /\bintimidate|threaten\b/.test(lower) ? 'Intimidation' : 'Persuasion';
    return {
      spokenText: `${actingChar.name} calls out boldly to test who is waiting ahead.`,
      actions: [
        {
          type: 'roll_check',
          characterName: actingChar.name,
          skill,
          label: `${skill} Check`,
          dc: 12,
        },
      ],
    };
  }

  return {
    spokenText: `Got it—${actingChar?.name ?? 'the party'} proceeds cautiously through ${campaign.location}. Ahead, shadows shift near the bottleneck as wind rustles the brush. Do you want to scout closer, call out, or ready an attack?`,
    actions: [],
  };
}

export async function processPlayerTurn(params: {
  campaign: Campaign;
  party: Character55e[];
  history: TranscriptMessage[];
  settings: AppSettings;
  speakerName?: string;
  transcript: string;
  manualRollValue?: number;
}): Promise<DmTurnResult> {
  const { campaign, party, history, settings, speakerName, transcript } = params;
  const resolvedManualRoll =
    params.manualRollValue ??
    (settings.manualRollOverride ? extractManualNaturalRoll(transcript) : undefined);

  const playerMsg = makeMessage(
    campaign.id,
    'player',
    speakerName?.trim() || 'Party',
    transcript,
  );

  // If a pending reaction exists and the user answered by voice ("yes", "cast shield", "no", "save it")
  if (campaign.combat.active && campaign.combat.pendingReaction) {
    const lower = transcript.toLowerCase();
    const declined = /\b(no|decline|skip|save it|pass|don'?t)\b/.test(lower);
    const rxResult = resolvePendingReaction({
      campaign,
      party,
      useReaction: !declined,
      reactionChoice: transcript,
      manualRollValue: resolvedManualRoll,
    });
    return {
      message: rxResult.messages[0],
      extraMessages: rxResult.messages.slice(1),
      campaign: rxResult.campaign,
      rolls: rxResult.rolls,
      unusedEconomy: null,
      pendingReaction: rxResult.pendingReaction,
    };
  }

  // Decide provider
  const geminiKey = settings.geminiApiKey || process.env.GEMINI_API_KEY;
  const openaiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY;
  const useGemini = settings.provider === 'gemini' && Boolean(geminiKey);
  const useOpenAi = settings.provider === 'openai' && Boolean(openaiKey);

  let aiDecision: {
    spokenText: string;
    sceneUpdate?: string;
    locationUpdate?: string;
    questLogAdd?: string;
    actions?: DmAction[];
  };

  if (useGemini || useOpenAi) {
    const sysPrompt = buildSystemPrompt(campaign, party, settings);
    const recentHistory = history
      .slice(-8)
      .map((m) => `${m.speakerName}: ${m.content}`)
      .join('\n');
    const userPrompt = `Recent conversation:\n${recentHistory}\n\nLatest player speech (${speakerName || 'Party'}): "${transcript}"`;

    try {
      aiDecision = useGemini
        ? await callGeminiJson(geminiKey!, settings.geminiModel, sysPrompt, userPrompt)
        : await callOpenAiJson(openaiKey!, settings.openaiModel, sysPrompt, userPrompt);
    } catch (err) {
      const demoFallback = runDemoDmTurn(campaign, party, speakerName, transcript, resolvedManualRoll);
      aiDecision = {
        ...demoFallback,
        spokenText: `${demoFallback.spokenText} (Switched to offline DM fallback: ${err instanceof Error ? err.message : 'API unavailable'})`,
      };
    }
  } else {
    aiDecision = runDemoDmTurn(campaign, party, speakerName, transcript, resolvedManualRoll);
  }

  let updatedCampaign: Campaign = {
    ...campaign,
    currentScene: aiDecision.sceneUpdate || campaign.currentScene,
    location: aiDecision.locationUpdate || campaign.location,
    questLog: aiDecision.questLogAdd
      ? [...campaign.questLog, aiDecision.questLogAdd]
      : campaign.questLog,
  };

  const actionExec = executeDmActions(
    updatedCampaign,
    party,
    aiDecision.actions ?? [],
    resolvedManualRoll,
  );
  updatedCampaign = actionExec.campaign;

  let spokenText = aiDecision.spokenText.trim();
  if (actionExec.eventsSummary.length > 0 && !useGemini && !useOpenAi) {
    // In Demo mode, blend exact server roll/combat outcomes cleanly
    const rollText = actionExec.eventsSummary.join(' ');
    if (!spokenText.includes(rollText)) {
      spokenText = `${spokenText} ${rollText}`.trim();
    }
  } else if (actionExec.eventsSummary.length > 0 && (useGemini || useOpenAi)) {
    // Ensure exact server dice totals are always spoken accurately
    spokenText = `${spokenText} [${actionExec.eventsSummary.join(' ')}]`;
  }

  let unusedEconomy: UnusedEconomyDetails | null = null;
  let unusedHint: string | undefined;
  const extraMessages: TranscriptMessage[] = [];
  const allRolls = [...actionExec.rolls];

  // Authoritative 5.5e guardrail: follow up on unused Bonus Action / Movement
  if (updatedCampaign.combat.active && !updatedCampaign.combat.pendingReaction) {
    const active = getActiveCombatant(updatedCampaign.combat);
    if (active?.isPlayer && !actionExec.turnAdvanced) {
      const charSheet = party.find((c) => c.id === active.characterId);
      const details = getUnusedEconomyDetails(active, charSheet);
      if (details.hasUnused && !isEndTurnPhrase(transcript)) {
        unusedEconomy = details;
        unusedHint = details.followUpPrompt;
        if (!spokenText.toLowerCase().includes('bonus action') && !spokenText.toLowerCase().includes('movement')) {
          spokenText = `${spokenText} ${details.followUpPrompt}`.trim();
        }
      }
    } else if (actionExec.turnAdvanced || (active && !active.isPlayer)) {
      // Enemy turn(s) run automatically after turn advance or if enemy rolled highest initiative!
      const enemyResult = runEnemyTurnsUntilPlayerOrReaction(updatedCampaign, party);
      updatedCampaign = enemyResult.campaign;
      extraMessages.push(...enemyResult.messages);
      allRolls.push(...enemyResult.rolls);
    }
  }

  // Keep summaryRecap up to date for multi-drive resume
  updatedCampaign.summaryRecap = buildRollingSummary(updatedCampaign, spokenText);

  const dmMsg = makeMessage(
    updatedCampaign.id,
    'dm',
    'Road Trip DM',
    spokenText,
    actionExec.rolls,
    unusedHint,
  );

  return {
    message: dmMsg,
    extraMessages: [playerMsg, ...extraMessages],
    campaign: updatedCampaign,
    rolls: allRolls,
    unusedEconomy,
    pendingReaction: updatedCampaign.combat.pendingReaction ?? null,
  };
}

export function endCurrentTurn(params: {
  campaign: Campaign;
  party: Character55e[];
}): {
  campaign: Campaign;
  messages: TranscriptMessage[];
  rolls: DiceRollRecord[];
  pendingReaction: PendingReaction | null;
} {
  if (!params.campaign.combat.active) {
    return {
      campaign: params.campaign,
      messages: [
        makeMessage(
          params.campaign.id,
          'dm',
          'Road Trip DM',
          'You are not currently in combat. Tell me what the party does next!',
        ),
      ],
      rolls: [],
      pendingReaction: null,
    };
  }

  const endingCombatant = getActiveCombatant(params.campaign.combat);
  let nextCampaign: Campaign = {
    ...params.campaign,
    combat: advanceTurn(params.campaign.combat),
  };

  const endMsg = makeMessage(
    nextCampaign.id,
    'system',
    'Turn Tracker',
    `${endingCombatant?.name ?? 'Active player'} ended their turn.`,
  );

  const enemyTurnResult = runEnemyTurnsUntilPlayerOrReaction(nextCampaign, params.party);
  nextCampaign = enemyTurnResult.campaign;
  nextCampaign.summaryRecap = buildRollingSummary(
    nextCampaign,
    enemyTurnResult.messages[enemyTurnResult.messages.length - 1]?.content ?? '',
  );

  return {
    campaign: nextCampaign,
    messages: [endMsg, ...enemyTurnResult.messages],
    rolls: enemyTurnResult.rolls,
    pendingReaction: enemyTurnResult.pendingReaction,
  };
}

export function resolvePendingReaction(params: {
  campaign: Campaign;
  party: Character55e[];
  useReaction: boolean;
  reactionChoice?: string;
  manualRollValue?: number;
}): {
  campaign: Campaign;
  messages: TranscriptMessage[];
  rolls: DiceRollRecord[];
  pendingReaction: PendingReaction | null;
} {
  const pending = params.campaign.combat.pendingReaction;
  if (!params.campaign.combat.active || !pending) {
    return {
      campaign: params.campaign,
      messages: [
        makeMessage(params.campaign.id, 'dm', 'Road Trip DM', 'There is no pending Reaction right now.'),
      ],
      rolls: [],
      pendingReaction: null,
    };
  }

  let current: Campaign = {
    ...params.campaign,
    combat: { ...params.campaign.combat, pendingReaction: null },
  };
  const rolls: DiceRollRecord[] = [];
  const messages: TranscriptMessage[] = [];

  const target = current.combat.combatants.find((c) => c.id === pending.targetCombatantId);
  const targetChar = params.party.find((p) => p.id === target?.characterId);

  if (params.useReaction && target) {
    current.combat = consumeEconomy(current.combat, target.id, { reaction: true });
    const choiceLower = (params.reactionChoice || pending.availableReactions[0] || '').toLowerCase();

    if (choiceLower.includes('shield')) {
      const boostedAc = target.ac + 5;
      const incoming = pending.pendingAttackTotal ?? 0;
      if (incoming > 0 && incoming < boostedAc) {
        messages.push(
          makeMessage(
            current.id,
            'dm',
            'Road Trip DM',
            `${target.name} flashes a Reaction to cast Shield, raising AC to ${boostedAc}! ${pending.triggeringActorName}'s attack (${incoming}) now misses completely!`,
          ),
        );
      } else {
        const dmg = pending.pendingDamage ?? 5;
        const hpRes = applyHpChange(current.combat, target.id, -dmg);
        current.combat = hpRes.combat;
        messages.push(
          makeMessage(
            current.id,
            'dm',
            'Road Trip DM',
            `${target.name} casts Shield (AC ${boostedAc}), but ${pending.triggeringActorName}'s attack (${incoming}) still pierces through for ${dmg} damage!`,
          ),
        );
      }
    } else if (choiceLower.includes('absorb')) {
      const dmg = Math.max(1, Math.floor((pending.pendingDamage ?? 6) / 2));
      const hpRes = applyHpChange(current.combat, target.id, -dmg);
      current.combat = hpRes.combat;
      messages.push(
        makeMessage(
          current.id,
          'dm',
          'Road Trip DM',
          `${target.name} reacts with Absorb Elements, halving the damage to ${dmg} HP!`,
        ),
      );
    } else if (choiceLower.includes('opportunity')) {
      const weapon = targetChar?.weapons[0];
      const atk = rollD20Test(target.name, 'Opportunity Attack', weapon?.attackBonus ?? 4, {
        manualNaturalRoll: params.manualRollValue,
      });
      rolls.push(atk);
      const enemy = current.combat.combatants.find(
        (c) => c.name.toLowerCase() === pending.triggeringActorName.toLowerCase(),
      );
      const hit = atk.isCritical || (!atk.isFumble && atk.total >= (enemy?.ac ?? 13));
      if (hit) {
        const dmg = rollDice(weapon?.damageDice ?? '1d8+3', {
          rollerName: target.name,
          label: 'Opportunity Attack Damage',
          critical: atk.isCritical,
        });
        rolls.push(dmg);
        if (enemy) {
          current.combat = applyHpChange(current.combat, enemy.id, -dmg.total).combat;
        }
        messages.push(
          makeMessage(
            current.id,
            'dm',
            'Road Trip DM',
            `${target.name} lashes out with an Opportunity Attack (${atk.total} to hit) and deals ${dmg.total} damage to ${pending.triggeringActorName}!`,
            rolls,
          ),
        );
      } else {
        messages.push(
          makeMessage(
            current.id,
            'dm',
            'Road Trip DM',
            `${target.name} swings an Opportunity Attack (${atk.total}) as ${pending.triggeringActorName} slips away, just missing!`,
            rolls,
          ),
        );
      }
    } else {
      const dmg = Math.max(1, Math.floor((pending.pendingDamage ?? 6) / 2));
      current.combat = applyHpChange(current.combat, target.id, -dmg).combat;
      messages.push(
        makeMessage(
          current.id,
          'dm',
          'Road Trip DM',
          `${target.name} uses their Reaction (${params.reactionChoice || pending.availableReactions[0]}), reducing the impact to ${dmg} damage.`,
        ),
      );
    }
  } else if (target) {
    const dmg = pending.pendingDamage ?? 5;
    const hpRes = applyHpChange(current.combat, target.id, -dmg);
    current.combat = hpRes.combat;
    const extra = hpRes.newlyBloodied ? ` ${target.name} is now Bloodied!` : '';
    messages.push(
      makeMessage(
        current.id,
        'dm',
        'Road Trip DM',
        `${target.name} saves their Reaction and takes ${dmg} damage (now ${hpRes.updatedCombatant?.currentHp ?? 0}/${target.maxHp} HP).${extra}`,
      ),
    );
  }

  // Advance past the enemy whose attack just resolved and run any remaining enemy turns
  const active = getActiveCombatant(current.combat);
  if (active && !active.isPlayer) {
    current.combat = advanceTurn(current.combat);
    const enemyCont = runEnemyTurnsUntilPlayerOrReaction(current, params.party);
    current = enemyCont.campaign;
    messages.push(...enemyCont.messages);
    rolls.push(...enemyCont.rolls);
  }

  return {
    campaign: current,
    messages,
    rolls,
    pendingReaction: current.combat.pendingReaction ?? null,
  };
}

function buildRollingSummary(campaign: Campaign, latestNarration: string): string {
  const combatNote = campaign.combat.active
    ? `Currently in Round ${campaign.combat.round} of combat at ${campaign.location}.`
    : `Exploring ${campaign.location}.`;
  return `${campaign.premise} ${combatNote} Most recently: ${latestNarration}`.slice(0, 600);
}

export function buildRecapNarration(
  campaign: Campaign,
  party: Character55e[],
  history: TranscriptMessage[],
): string {
  const partyNames = party.map((c) => `${c.name} (${c.currentHp}/${c.maxHp} HP)`).join(', ');
  const lastDmMsg = [...history].reverse().find((m) => m.role === 'dm');

  if (campaign.combat.active) {
    const active = getActiveCombatant(campaign.combat);
    return `Previously on ${campaign.title}: Your party—${partyNames}—is locked in Round ${campaign.combat.round} of combat at ${campaign.location}. ${
      active
        ? `It is ${active.name}'s turn${active.playerName ? ` (${active.playerName})` : ''}.`
        : ''
    } ${lastDmMsg ? lastDmMsg.content : 'What do you do?'}`;
  }

  return `Previously on ${campaign.title}: Our heroes—${partyNames}—are at ${campaign.location}. ${
    campaign.summaryRecap || campaign.currentScene
  } What would you like to do next?`;
}
