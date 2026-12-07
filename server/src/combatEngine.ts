import crypto from 'node:crypto';
import {
  abilityMod,
  formatRollForSpeech,
  rollD20Test,
  type Character55e,
  type Combatant,
  type CombatState,
  type DiceRollRecord,
  type EnemyTemplate,
  type PendingReaction,
  type TurnEconomy,
} from '@road-trip-dm/shared';

export function createEmptyCombatState(): CombatState {
  return {
    active: false,
    round: 0,
    turnIndex: 0,
    combatants: [],
    pendingReaction: null,
  };
}

export function freshTurnEconomy(speedFt: number): TurnEconomy {
  return {
    actionUsed: false,
    bonusActionUsed: false,
    movementRemainingFt: speedFt,
    movementMaxFt: speedFt,
    reactionAvailable: true,
    freeObjectInteractionUsed: false,
    nickAttackUsed: false,
  };
}

export function startCombat(
  party: Character55e[],
  enemies: EnemyTemplate[],
  options: {
    surprisedNames?: string[];
    manualInitiatives?: Record<string, number>;
  } = {},
): { combat: CombatState; rolls: DiceRollRecord[]; announcement: string } {
  const surprisedSet = new Set((options.surprisedNames ?? []).map((s) => s.toLowerCase()));
  const rolls: DiceRollRecord[] = [];
  const combatants: Combatant[] = [];

  for (const pc of party) {
    const isSurprised = surprisedSet.has(pc.name.toLowerCase());
    const manualVal = options.manualInitiatives?.[pc.name];
    const roll = rollD20Test(pc.name, 'Initiative', pc.initiativeBonus, {
      advantage: isSurprised ? 'disadvantage' : 'normal',
      manualNaturalRoll: manualVal,
    });
    rolls.push(roll);

    combatants.push({
      id: `pc-${pc.id}`,
      characterId: pc.id,
      name: pc.name,
      playerName: pc.playerName,
      isPlayer: true,
      initiative: roll.total,
      initiativeRolledWithDisadvantage: isSurprised,
      maxHp: pc.maxHp,
      currentHp: pc.currentHp,
      tempHp: pc.tempHp,
      ac: pc.ac,
      speedFt: pc.speedFt,
      conditions: [],
      bloodied: pc.currentHp > 0 && pc.currentHp <= Math.floor(pc.maxHp / 2),
      turnEconomy: freshTurnEconomy(pc.speedFt),
      deathSaves: { successes: 0, failures: 0 },
    });
  }

  // Deduplicate enemy names (e.g. Goblin Raider 1, Goblin Raider 2)
  const nameCounts = new Map<string, number>();
  for (const enemy of enemies) {
    nameCounts.set(enemy.name, (nameCounts.get(enemy.name) ?? 0) + 1);
  }
  const seenCounts = new Map<string, number>();

  for (const enemy of enemies) {
    const totalOfName = nameCounts.get(enemy.name) ?? 1;
    const nextIdx = (seenCounts.get(enemy.name) ?? 0) + 1;
    seenCounts.set(enemy.name, nextIdx);
    const displayName = totalOfName > 1 ? `${enemy.name} ${nextIdx}` : enemy.name;

    const isSurprised =
      surprisedSet.has(enemy.name.toLowerCase()) || surprisedSet.has(displayName.toLowerCase());
    const roll = rollD20Test(displayName, 'Initiative', enemy.initiativeBonus, {
      advantage: isSurprised ? 'disadvantage' : 'normal',
    });
    rolls.push(roll);

    combatants.push({
      id: `enemy-${crypto.randomUUID().slice(0, 8)}`,
      name: displayName,
      isPlayer: false,
      initiative: roll.total,
      initiativeRolledWithDisadvantage: isSurprised,
      maxHp: enemy.maxHp,
      currentHp: enemy.maxHp,
      tempHp: 0,
      ac: enemy.ac,
      speedFt: enemy.speedFt,
      conditions: [],
      bloodied: false,
      turnEconomy: freshTurnEconomy(enemy.speedFt),
      statBlockSummary: enemy.statBlockSummary,
      attackBonus: enemy.attackBonus,
      damageDice: enemy.damageDice,
    });
  }

  // Sort descending by initiative; tiebreak players before enemies
  combatants.sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const orderSummary = combatants.map((c) => `${c.name} (${c.initiative})`).join(', ');
  const first = combatants[0];
  const surpriseNote =
    surprisedSet.size > 0
      ? ` Surprised combatants rolled Initiative with Disadvantage per 2024 rules.`
      : '';
  const announcement = `Initiative is rolled! Order: ${orderSummary}.${surpriseNote} ${
    first?.isPlayer
      ? `${first.name} (${first.playerName || 'Player'}), you are up first—what do you do?`
      : `${first?.name} acts first!`
  }`;

  return {
    combat: {
      active: true,
      round: 1,
      turnIndex: 0,
      combatants,
      pendingReaction: null,
    },
    rolls,
    announcement,
  };
}

export function getActiveCombatant(combat: CombatState): Combatant | null {
  if (!combat.active || combat.combatants.length === 0) return null;
  return combat.combatants[combat.turnIndex] ?? null;
}

export interface UnusedEconomyDetails {
  hasUnused: boolean;
  unusedParts: string[];
  suggestedBonusActions: string[];
  movementRemainingFt: number;
  followUpPrompt: string;
}

export function getUnusedEconomyDetails(
  combatant: Combatant,
  character?: Character55e | null,
): UnusedEconomyDetails {
  const unusedParts: string[] = [];
  const suggestedBonusActions: string[] = [];

  if (!combatant.turnEconomy.actionUsed) {
    unusedParts.push('Action');
  }

  if (!combatant.turnEconomy.bonusActionUsed) {
    unusedParts.push('Bonus Action');
    if (character) {
      for (const feat of character.features) {
        if (feat.actionType === 'bonus_action') {
          suggestedBonusActions.push(feat.name);
        }
      }
      for (const item of character.inventory) {
        if (item.bonusActionUsable && item.quantity > 0) {
          suggestedBonusActions.push(`Drink ${item.name} (${item.quantity} left)`);
        }
      }
    }
  }

  if (combatant.turnEconomy.movementRemainingFt > 0) {
    unusedParts.push(`${combatant.turnEconomy.movementRemainingFt} ft of Movement`);
  }

  const hasUnused = !combatant.turnEconomy.bonusActionUsed || combatant.turnEconomy.movementRemainingFt > 0;
  let followUpPrompt = '';

  if (hasUnused) {
    const baNote =
      !combatant.turnEconomy.bonusActionUsed
        ? suggestedBonusActions.length > 0
          ? `your Bonus Action (you have ${suggestedBonusActions.slice(0, 3).join(', ')})`
          : 'your Bonus Action'
        : '';
    const moveNote =
      combatant.turnEconomy.movementRemainingFt > 0
        ? `${combatant.turnEconomy.movementRemainingFt} ft of Movement`
        : '';
    const joined = [baNote, moveNote].filter(Boolean).join(' and ');
    followUpPrompt = `${combatant.name}, you still have ${joined} remaining. Would you like to use them, or end your turn?`;
  }

  return {
    hasUnused,
    unusedParts,
    suggestedBonusActions,
    movementRemainingFt: combatant.turnEconomy.movementRemainingFt,
    followUpPrompt,
  };
}

export function consumeEconomy(
  combat: CombatState,
  combatantId: string,
  usage: {
    action?: boolean;
    bonusAction?: boolean;
    movementFt?: number;
    reaction?: boolean;
    freeObject?: boolean;
    nickAttack?: boolean;
  },
): CombatState {
  const combatants = combat.combatants.map((c) => {
    if (c.id !== combatantId) return c;
    const nextMove =
      typeof usage.movementFt === 'number'
        ? Math.max(0, c.turnEconomy.movementRemainingFt - Math.max(0, usage.movementFt))
        : c.turnEconomy.movementRemainingFt;
    return {
      ...c,
      turnEconomy: {
        ...c.turnEconomy,
        actionUsed: usage.action ? true : c.turnEconomy.actionUsed,
        bonusActionUsed: usage.bonusAction ? true : c.turnEconomy.bonusActionUsed,
        movementRemainingFt: nextMove,
        reactionAvailable: usage.reaction ? false : c.turnEconomy.reactionAvailable,
        freeObjectInteractionUsed: usage.freeObject
          ? true
          : c.turnEconomy.freeObjectInteractionUsed,
        nickAttackUsed: usage.nickAttack ? true : c.turnEconomy.nickAttackUsed,
      },
    };
  });
  return { ...combat, combatants };
}

export function applyHpChange(
  combat: CombatState,
  combatantId: string,
  deltaHp: number,
): {
  combat: CombatState;
  updatedCombatant: Combatant | null;
  concentrationCheckDc: number | null;
  newlyBloodied: boolean;
  newlyDefeated: boolean;
} {
  let updatedCombatant: Combatant | null = null;
  let concentrationCheckDc: number | null = null;
  let newlyBloodied = false;
  let newlyDefeated = false;

  const combatants = combat.combatants.map((c) => {
    if (c.id !== combatantId) return c;
    let currentHp = c.currentHp;
    let tempHp = c.tempHp;
    const wasBloodied = c.bloodied;
    const wasZero = currentHp <= 0;

    if (deltaHp < 0) {
      let dmg = Math.abs(deltaHp);
      if (tempHp > 0) {
        const absorbed = Math.min(tempHp, dmg);
        tempHp -= absorbed;
        dmg -= absorbed;
      }
      currentHp = Math.max(0, currentHp - dmg);
      if (c.concentrationSpell && dmg > 0 && currentHp > 0) {
        concentrationCheckDc = Math.max(10, Math.floor(dmg / 2));
      }
    } else if (deltaHp > 0) {
      currentHp = Math.min(c.maxHp, currentHp + deltaHp);
    }

    const bloodied = currentHp > 0 && currentHp <= Math.floor(c.maxHp / 2);
    newlyBloodied = !wasBloodied && bloodied;
    newlyDefeated = !wasZero && currentHp === 0;

    let conditions = [...c.conditions];
    if (currentHp === 0) {
      const koTag = c.isPlayer ? 'Unconscious' : 'Defeated';
      if (!conditions.includes(koTag)) conditions.push(koTag);
    } else {
      conditions = conditions.filter((cond) => cond !== 'Unconscious' && cond !== 'Defeated');
    }

    updatedCombatant = {
      ...c,
      currentHp,
      tempHp,
      bloodied,
      conditions,
    };
    return updatedCombatant;
  });

  return {
    combat: { ...combat, combatants },
    updatedCombatant,
    concentrationCheckDc,
    newlyBloodied,
    newlyDefeated,
  };
}

export function detectAvailableReactions(
  combat: CombatState,
  partyCharacters: Character55e[],
  trigger: {
    type: 'leaves_reach' | 'attack_hit' | 'spell_cast' | 'damage_taken';
    targetCombatantId?: string;
    actorName: string;
    attackTotal?: number;
    damage?: number;
  },
): PendingReaction | null {
  if (!combat.active || combat.combatants.length === 0) return null;

  const candidates = trigger.targetCombatantId
    ? combat.combatants.filter((c) => c.id === trigger.targetCombatantId)
    : combat.combatants.filter((c) => c.isPlayer);

  for (const candidate of candidates) {
    if (!candidate.isPlayer || candidate.currentHp <= 0 || !candidate.turnEconomy.reactionAvailable) {
      continue;
    }
    const sheet = partyCharacters.find((ch) => ch.id === candidate.characterId);
    if (!sheet) continue;

    const matchingFeatures = sheet.features.filter(
      (f) => f.actionType === 'reaction' && (f.reactionTrigger === trigger.type || !f.reactionTrigger),
    );
    const matchingSpells = sheet.spells.filter(
      (s) =>
        s.castingTime === 'reaction' &&
        (s.reactionTrigger === trigger.type ||
          (trigger.type === 'attack_hit' && s.name.toLowerCase().includes('shield'))),
    );

    const names = Array.from(
      new Set([
        ...matchingFeatures.map((f) => f.name),
        ...matchingSpells.map((s) => `${s.name} (Spell)`),
      ]),
    );

    // Filter out Opportunity Attack for attack_hit/damage_taken/spell_cast unless leaves_reach
    const filtered = names.filter((name) => {
      if (trigger.type !== 'leaves_reach' && name.toLowerCase().includes('opportunity attack')) {
        return false;
      }
      return true;
    });

    if (filtered.length > 0) {
      const triggerDescription =
        trigger.type === 'attack_hit'
          ? `${trigger.actorName} rolled ${trigger.attackTotal ?? 'a hit'} against ${candidate.name} (AC ${candidate.ac}) for ${trigger.damage ?? '?'} damage!`
          : trigger.type === 'leaves_reach'
            ? `${trigger.actorName} is moving out of ${candidate.name}'s melee reach!`
            : trigger.type === 'spell_cast'
              ? `${trigger.actorName} is casting a spell!`
              : `${candidate.name} is about to take ${trigger.damage ?? ''} damage from ${trigger.actorName}!`;

      return {
        id: crypto.randomUUID(),
        targetCombatantId: candidate.id,
        targetName: candidate.name,
        playerName: candidate.playerName,
        triggerDescription,
        availableReactions: filtered,
        triggeringActorName: trigger.actorName,
        pendingDamage: trigger.damage,
        pendingAttackTotal: trigger.attackTotal,
      };
    }
  }

  return null;
}

export function advanceTurn(combat: CombatState): CombatState {
  if (!combat.active || combat.combatants.length === 0) return combat;

  const total = combat.combatants.length;
  let nextIndex = combat.turnIndex;
  let nextRound = combat.round;

  for (let steps = 1; steps <= total; steps += 1) {
    const candidateIdx = (combat.turnIndex + steps) % total;
    if (candidateIdx <= combat.turnIndex) {
      nextRound += 1;
    }
    const candidate = combat.combatants[candidateIdx];
    // Skip defeated enemies; downed PCs still get death save turns
    if (!candidate.isPlayer && candidate.currentHp <= 0) {
      continue;
    }
    nextIndex = candidateIdx;
    break;
  }

  const combatants = combat.combatants.map((c, idx) => {
    if (idx !== nextIndex) return c;
    return {
      ...c,
      turnEconomy: freshTurnEconomy(c.speedFt),
    };
  });

  return {
    ...combat,
    round: nextRound,
    turnIndex: nextIndex,
    combatants,
    pendingReaction: null,
  };
}

export function checkCombatResolution(combat: CombatState): {
  enemiesAllDefeated: boolean;
  partyAllDown: boolean;
} {
  if (!combat.active) return { enemiesAllDefeated: false, partyAllDown: false };
  const enemies = combat.combatants.filter((c) => !c.isPlayer);
  const players = combat.combatants.filter((c) => c.isPlayer);
  return {
    enemiesAllDefeated: enemies.length > 0 && enemies.every((e) => e.currentHp <= 0),
    partyAllDown: players.length > 0 && players.every((p) => p.currentHp <= 0),
  };
}

export function summarizeRollForContext(rolls: DiceRollRecord[]): string {
  return rolls.map(formatRollForSpeech).join('; ');
}

export function getSkillModifier(character: Character55e, skillName: string, abilityMap: Record<string, keyof Character55e['abilities']>): number {
  const ab = abilityMap[skillName] ?? 'wis';
  const base = abilityMod(character.abilities[ab]);
  const isExpert = character.skillExpertise.some((s) => s.toLowerCase() === skillName.toLowerCase());
  const isProf = character.skillProficiencies.some((s) => s.toLowerCase() === skillName.toLowerCase());
  return base + (isExpert ? character.proficiencyBonus * 2 : isProf ? character.proficiencyBonus : 0);
}
