import type { AbilityKey, WeaponMastery } from './types.js';

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonusForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(20, Math.floor(level)));
  return Math.ceil(clamped / 4) + 1;
}

export const SKILL_ABILITY_MAP: Record<string, AbilityKey> = {
  Acrobatics: 'dex',
  'Animal Handling': 'wis',
  Arcana: 'int',
  Athletics: 'str',
  Deception: 'cha',
  History: 'int',
  Insight: 'wis',
  Intimidation: 'cha',
  Investigation: 'int',
  Medicine: 'wis',
  Nature: 'int',
  Perception: 'wis',
  Performance: 'cha',
  Persuasion: 'cha',
  Religion: 'int',
  'Sleight of Hand': 'dex',
  Stealth: 'dex',
  Survival: 'wis',
};

export const WEAPON_MASTERY_RULES: Record<WeaponMastery, string> = {
  Cleave: 'On hit, once per turn make an extra melee attack against a second creature within 5 ft of the first (no ability mod to damage unless negative).',
  Graze: 'On miss, deal damage equal to your ability modifier used for the attack (minimum 0).',
  Nick: 'Make the extra Light-weapon attack as part of the Attack action instead of using your Bonus Action (once per turn).',
  Push: 'On hit, push a Large or smaller target up to 10 ft straight away from you.',
  Sap: 'On hit, target has Disadvantage on its next attack roll before the start of your next turn.',
  Slow: 'On hit, reduce target speed by 10 ft until the start of your next turn.',
  Topple: 'On hit, target must make a CON save (DC 8 + attack ability mod + PB) or fall Prone.',
  Vex: 'On hit, gain Advantage on your next attack roll against that target before the end of your next turn.',
};

export const DEFAULT_WEAPON_MASTERY_BY_NAME: Record<string, WeaponMastery> = {
  longsword: 'Sap',
  shortsword: 'Vex',
  dagger: 'Nick',
  scimitar: 'Nick',
  longbow: 'Slow',
  warhammer: 'Push',
  handaxe: 'Vex',
  greatsword: 'Graze',
  battleaxe: 'Topple',
  greataxe: 'Cleave',
  rapier: 'Vex',
  quarterstaff: 'Topple',
  spear: 'Sap',
  mace: 'Sap',
  javelin: 'Slow',
  shortbow: 'Vex',
  'light crossbow': 'Slow',
  'heavy crossbow': 'Push',
  maul: 'Topple',
  halberd: 'Cleave',
  glaive: 'Graze',
  morningstar: 'Sap',
  trident: 'Topple',
  pike: 'Push',
};

export function inferWeaponMastery(weaponName: string): WeaponMastery | undefined {
  const lower = weaponName.toLowerCase();
  for (const [key, mastery] of Object.entries(DEFAULT_WEAPON_MASTERY_BY_NAME)) {
    if (lower.includes(key)) {
      return mastery;
    }
  }
  return undefined;
}

export const RULES_55E_SUMMARY = {
  edition: 'D&D 5.5e (2024 Revised Core Rules)',
  surprise: 'Surprised creatures have Disadvantage on their Initiative roll (no skipped first turn).',
  potions: 'Drinking or administering a Potion of Healing takes a Bonus Action.',
  bloodied: 'A creature is Bloodied when its current HP is at or below half its maximum HP.',
  exhaustion: 'Each Exhaustion level gives -2 to all D20 Tests and -5 ft Speed; death occurs at level 6.',
  heroicInspiration: 'Heroic Inspiration lets you reroll any single die (including d20 or damage) immediately after rolling.',
  standardActions: [
    'Attack',
    'Dash',
    'Disengage',
    'Dodge',
    'Help',
    'Hide',
    'Influence',
    'Magic',
    'Ready',
    'Search',
    'Study',
    'Utilize',
  ],
} as const;
