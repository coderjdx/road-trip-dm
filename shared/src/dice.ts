import crypto from 'node:crypto';
import type { DiceRollRecord } from './types.js';

export interface RollOptions {
  advantage?: 'advantage' | 'disadvantage' | 'normal';
  critical?: boolean;
  manualNaturalRoll?: number;
  heroicInspirationUsed?: boolean;
}

export interface ParsedFormula {
  count: number;
  sides: number;
  modifier: number;
  normalized: string;
}

export function parseDiceFormula(formula: string): ParsedFormula {
  const cleaned = formula.replace(/\s+/g, '').toLowerCase();
  const match = /^(\d*)d(\d+)([+-]\d+)?$/.exec(cleaned);
  if (!match) {
    const flat = Number(cleaned);
    if (Number.isFinite(flat)) {
      return { count: 0, sides: 0, modifier: Math.trunc(flat), normalized: `${Math.trunc(flat)}` };
    }
    throw new Error(`Invalid dice formula: "${formula}"`);
  }
  const count = match[1] ? Number(match[1]) : 1;
  const sides = Number(match[2]);
  const modifier = match[3] ? Number(match[3]) : 0;
  if (count < 1 || count > 100 || sides < 2 || sides > 1000) {
    throw new Error(`Dice formula out of bounds: "${formula}"`);
  }
  const modStr = modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : '';
  return { count, sides, modifier, normalized: `${count}d${sides}${modStr}` };
}

function randomDie(sides: number): number {
  return crypto.randomInt(1, sides + 1);
}

export function rollDice(
  formula: string,
  options: RollOptions & { rollerName?: string; label?: string } = {},
): DiceRollRecord {
  const parsed = parseDiceFormula(formula);
  const advantage = options.advantage ?? 'normal';
  const rollerName = options.rollerName ?? 'DM';
  const label = options.label ?? parsed.normalized;

  if (parsed.count === 0) {
    return {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      rollerName,
      label,
      formula: parsed.normalized,
      rolls: [],
      keptRolls: [],
      modifier: parsed.modifier,
      total: parsed.modifier,
      advantage: 'normal',
      isManualOverride: typeof options.manualNaturalRoll === 'number',
      heroicInspirationUsed: options.heroicInspirationUsed,
    };
  }

  let effectiveCount = parsed.count;
  if (options.critical) {
    effectiveCount = parsed.count * 2;
  }

  let rolls: number[] = [];
  let keptRolls: number[] = [];

  if (typeof options.manualNaturalRoll === 'number' && parsed.count === 1 && parsed.sides === 20) {
    const clamped = Math.max(1, Math.min(20, Math.trunc(options.manualNaturalRoll)));
    rolls = [clamped];
    keptRolls = [clamped];
  } else if (parsed.count === 1 && parsed.sides === 20 && advantage !== 'normal') {
    const r1 = randomDie(20);
    const r2 = randomDie(20);
    rolls = [r1, r2];
    keptRolls = [advantage === 'advantage' ? Math.max(r1, r2) : Math.min(r1, r2)];
  } else {
    for (let i = 0; i < effectiveCount; i += 1) {
      const val = randomDie(parsed.sides);
      rolls.push(val);
      keptRolls.push(val);
    }
  }

  const diceSum = keptRolls.reduce((sum, n) => sum + n, 0);
  const total = diceSum + parsed.modifier;
  const isD20Single = parsed.count === 1 && parsed.sides === 20;
  const isCritical = isD20Single && keptRolls[0] === 20;
  const isFumble = isD20Single && keptRolls[0] === 1;

  const modStr = parsed.modifier > 0 ? `+${parsed.modifier}` : parsed.modifier < 0 ? `${parsed.modifier}` : '';
  const displayFormula = options.critical ? `${effectiveCount}d${parsed.sides}${modStr}` : parsed.normalized;

  return {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    rollerName,
    label,
    formula: displayFormula,
    rolls,
    keptRolls,
    modifier: parsed.modifier,
    total,
    advantage,
    isCritical,
    isFumble,
    isManualOverride: typeof options.manualNaturalRoll === 'number',
    heroicInspirationUsed: options.heroicInspirationUsed,
  };
}

export function rollD20Test(
  rollerName: string,
  label: string,
  modifier: number,
  options: RollOptions = {},
): DiceRollRecord {
  const modStr = modifier >= 0 ? `+${modifier}` : `${modifier}`;
  return rollDice(`1d20${modStr}`, {
    ...options,
    rollerName,
    label,
  });
}

export function formatRollForSpeech(roll: DiceRollRecord): string {
  const advText =
    roll.advantage === 'advantage'
      ? ' with Advantage'
      : roll.advantage === 'disadvantage'
        ? ' with Disadvantage'
        : '';
  const critText = roll.isCritical ? ' (Natural 20!)' : roll.isFumble ? ' (Natural 1!)' : '';
  const manualText = roll.isManualOverride ? ' [manual]' : '';
  return `${roll.rollerName} rolled ${roll.total} on ${roll.label}${advText}${critText}${manualText}`;
}
