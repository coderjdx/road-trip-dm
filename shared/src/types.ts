export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type WeaponMastery =
  | 'Cleave'
  | 'Graze'
  | 'Nick'
  | 'Push'
  | 'Sap'
  | 'Slow'
  | 'Topple'
  | 'Vex';

export interface Weapon55e {
  name: string;
  attackBonus: number;
  damageDice: string;
  damageType: string;
  properties: string[];
  mastery?: WeaponMastery;
  rangeFt?: number;
}

export interface Spell55e {
  name: string;
  level: number;
  castingTime: 'action' | 'bonus_action' | 'reaction' | 'other';
  concentration: boolean;
  summary: string;
  reactionTrigger?: string;
}

export interface Feature55e {
  name: string;
  actionType: 'action' | 'bonus_action' | 'reaction' | 'passive';
  summary: string;
  usesPerRest?: number;
  usesRemaining?: number;
  restType?: 'short' | 'long';
  reactionTrigger?: string;
}

export interface CharacterClassEntry {
  name: string;
  subclass?: string;
  level: number;
}

export interface InventoryItem55e {
  name: string;
  quantity: number;
  isConsumable?: boolean;
  bonusActionUsable?: boolean;
}

export interface Character55e {
  id: string;
  name: string;
  playerName: string;
  source: 'premade' | 'custom' | 'dndbeyond';
  dndBeyondId?: string;
  species: string;
  background: string;
  classes: CharacterClassEntry[];
  level: number;
  abilities: Record<AbilityKey, number>;
  proficiencyBonus: number;
  maxHp: number;
  currentHp: number;
  tempHp: number;
  ac: number;
  speedFt: number;
  initiativeBonus: number;
  savingThrowProficiencies: AbilityKey[];
  skillProficiencies: string[];
  skillExpertise: string[];
  weapons: Weapon55e[];
  spells: Spell55e[];
  spellSlots: Record<string, { max: number; used: number }>;
  features: Feature55e[];
  inventory: InventoryItem55e[];
  heroicInspiration: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TurnEconomy {
  actionUsed: boolean;
  bonusActionUsed: boolean;
  movementRemainingFt: number;
  movementMaxFt: number;
  reactionAvailable: boolean;
  freeObjectInteractionUsed: boolean;
  nickAttackUsed: boolean;
}

export interface Combatant {
  id: string;
  characterId?: string;
  name: string;
  playerName?: string;
  isPlayer: boolean;
  initiative: number;
  initiativeRolledWithDisadvantage?: boolean;
  maxHp: number;
  currentHp: number;
  tempHp: number;
  ac: number;
  speedFt: number;
  conditions: string[];
  bloodied: boolean;
  concentrationSpell?: string;
  turnEconomy: TurnEconomy;
  deathSaves?: { successes: number; failures: number };
  statBlockSummary?: string;
  attackBonus?: number;
  damageDice?: string;
}

export interface PendingReaction {
  id: string;
  targetCombatantId: string;
  targetName: string;
  playerName?: string;
  triggerDescription: string;
  availableReactions: string[];
  triggeringActorName: string;
  pendingDamage?: number;
  pendingAttackTotal?: number;
}

export interface CombatState {
  active: boolean;
  round: number;
  turnIndex: number;
  combatants: Combatant[];
  pendingReaction?: PendingReaction | null;
  lastEconomyPromptedTurnKey?: string;
}

export interface DiceRollRecord {
  id: string;
  timestamp: string;
  rollerName: string;
  label: string;
  formula: string;
  rolls: number[];
  keptRolls: number[];
  modifier: number;
  total: number;
  advantage?: 'advantage' | 'disadvantage' | 'normal';
  isCritical?: boolean;
  isFumble?: boolean;
  isManualOverride?: boolean;
  heroicInspirationUsed?: boolean;
}

export interface Campaign {
  id: string;
  title: string;
  adventureId?: string;
  premise: string;
  tone: string;
  partyCharacterIds: string[];
  currentScene: string;
  location: string;
  questLog: string[];
  combat: CombatState;
  summaryRecap: string;
  createdAt: string;
  updatedAt: string;
}

export interface TranscriptMessage {
  id: string;
  campaignId: string;
  role: 'dm' | 'player' | 'system';
  speakerName: string;
  content: string;
  rolls?: DiceRollRecord[];
  unusedEconomyHint?: string;
  createdAt: string;
}

export interface AppSettings {
  provider: 'demo' | 'gemini' | 'openai';
  geminiApiKey?: string;
  geminiModel: string;
  geminiVoice?: string;
  openaiApiKey?: string;
  openaiModel: string;
  voiceMode: 'conversational' | 'wake_word';
  speechInputMode?: 'auto' | 'browser' | 'ai_mic';
  wakeWord: string;
  manualRollOverride: boolean;
  ttsRate: number;
}

export interface EnemyTemplate {
  name: string;
  maxHp: number;
  ac: number;
  speedFt: number;
  initiativeBonus: number;
  attackBonus: number;
  damageDice: string;
  statBlockSummary?: string;
}

export interface StarterAdventure {
  id: string;
  tier: 'Tier 1' | 'Tier 2' | 'Tier 3';
  recommendedLevel: 1 | 3 | 5 | 6 | 8 | 9;
  title: string;
  subtitle: string;
  recommendedLevels: string;
  estimatedDriveMinutes: number;
  tone: string;
  premise: string;
  startingLocation: string;
  openingNarration: string;
  questHook: string;
  encounters: {
    id: string;
    name: string;
    triggerKeywords: string[];
    introNarration: string;
    enemies: EnemyTemplate[];
  }[];
  locations: string[];
  npcs: string[];
}
