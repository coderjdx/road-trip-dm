import crypto from 'node:crypto';
import {
  abilityMod,
  inferWeaponMastery,
  proficiencyBonusForLevel,
  SKILL_ABILITY_MAP,
  type AbilityKey,
  type Character55e,
  type CharacterClassEntry,
  type Feature55e,
  type InventoryItem55e,
  type Spell55e,
  type Weapon55e,
} from '@road-trip-dm/shared';

const ABILITY_ID_MAP: Record<number, AbilityKey> = {
  1: 'str',
  2: 'dex',
  3: 'con',
  4: 'int',
  5: 'wis',
  6: 'cha',
};

const MODIFIER_STAT_SUBTYPE_MAP: Record<string, AbilityKey> = {
  'strength-score': 'str',
  'dexterity-score': 'dex',
  'constitution-score': 'con',
  'intelligence-score': 'int',
  'wisdom-score': 'wis',
  'charisma-score': 'cha',
};

const BONUS_ACTION_FEATURE_KEYWORDS: { keyword: string; summary: string }[] = [
  { keyword: 'cunning action', summary: 'Dash, Disengage, or Hide as a Bonus Action.' },
  { keyword: 'second wind', summary: 'Regain 1d10 + Fighter level HP as a Bonus Action.' },
  { keyword: 'rage', summary: 'Enter Rage as a Bonus Action.' },
  { keyword: 'bardic inspiration', summary: 'Grant an ally a Bardic Inspiration die as a Bonus Action.' },
  { keyword: 'flurry of blows', summary: 'Spend 1 Focus Point to make two Unarmed Strikes as a Bonus Action.' },
  { keyword: 'patient defense', summary: 'Take Disengage as a Bonus Action (or Dodge with Focus).' },
  { keyword: 'step of the wind', summary: 'Take Dash as a Bonus Action.' },
  { keyword: 'font of magic', summary: 'Convert Sorcery Points and Spell Slots as a Bonus Action.' },
  { keyword: 'wild shape', summary: 'Assume a Beast shape as a Bonus Action (2024 Druid).' },
  { keyword: 'fast hands', summary: 'Sleight of Hand or Utilize an object as a Bonus Action.' },
  { keyword: 'vow of enmity', summary: 'Gain Advantage on attacks against a creature within 30 ft.' },
  { keyword: 'lay on hands', summary: 'Heal yourself or a touched creature as a Bonus Action (2024 Paladin).' },
  { keyword: "hunter's mark", summary: "Cast or move Hunter's Mark as a Bonus Action." },
];

const REACTION_FEATURE_KEYWORDS: { keyword: string; trigger: string; summary: string }[] = [
  { keyword: 'uncanny dodge', trigger: 'damage_taken', summary: 'Halve damage from an attack that hits you.' },
  { keyword: 'deflect attacks', trigger: 'damage_taken', summary: 'Reduce incoming attack damage as a Reaction.' },
  { keyword: 'deflect missiles', trigger: 'damage_taken', summary: 'Reduce incoming ranged damage as a Reaction.' },
  { keyword: 'sentinel', trigger: 'leaves_reach', summary: 'Make an opportunity attack that drops target speed to 0.' },
  { keyword: 'war caster', trigger: 'leaves_reach', summary: 'Cast a single-target spell as an Opportunity Attack.' },
  { keyword: 'interception', trigger: 'damage_taken', summary: 'Reduce damage to an ally within 5 ft by 1d10 + PB.' },
  { keyword: 'protection', trigger: 'attack_hit', summary: 'Impose Disadvantage on an attack against an adjacent ally.' },
];

const REACTION_SPELL_TRIGGERS: Record<string, string> = {
  shield: 'attack_hit',
  'absorb elements': 'damage_taken',
  counterspell: 'spell_cast',
  'hellish rebuke': 'damage_taken',
  'feather fall': 'falling',
  silvery: 'attack_hit',
};

export function extractCharacterId(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d{4,15}$/.test(trimmed)) {
    return trimmed;
  }
  const urlMatch = /(?:dndbeyond\.com|ddb\.ac).*?\/characters\/(\d{4,15})/i.exec(trimmed);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  return null;
}

export async function fetchDndBeyondCharacter(characterId: string): Promise<unknown> {
  const url = `https://character-service.dndbeyond.com/character/v5/character/${characterId}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RoadTripDM/1.0 (+https://github.com/road-trip-dm)',
      },
      signal: controller.signal,
    });

    if (res.status === 403 || res.status === 401) {
      throw new Error(
        `D&D Beyond character ${characterId} is private (HTTP ${res.status}). On D&D Beyond, open Character Settings -> Character Privacy -> Public, or paste the character JSON instead.`,
      );
    }
    if (res.status === 404) {
      throw new Error(`D&D Beyond character ${characterId} was not found (HTTP 404).`);
    }
    if (!res.ok) {
      throw new Error(`D&D Beyond returned HTTP ${res.status} while fetching character ${characterId}.`);
    }

    const payload = (await res.json()) as { success?: boolean; message?: string; data?: unknown };
    if (payload && payload.success === false) {
      throw new Error(
        payload.message ||
          `D&D Beyond rejected access to character ${characterId}. Ensure the sheet is set to Public.`,
      );
    }
    return payload;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Timed out waiting for D&D Beyond character service.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function collectModifiers(data: Record<string, any>): Record<string, any>[] {
  const modifiersObj = data.modifiers;
  if (!modifiersObj || typeof modifiersObj !== 'object') {
    return [];
  }
  const buckets = ['race', 'class', 'background', 'item', 'feat', 'condition'];
  const all: Record<string, any>[] = [];
  for (const key of buckets) {
    if (Array.isArray(modifiersObj[key])) {
      all.push(...modifiersObj[key]);
    }
  }
  return all;
}

function stripHtml(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeSkillName(subType: string): string | null {
  const normalized = subType.replace(/-/g, ' ').toLowerCase();
  for (const skill of Object.keys(SKILL_ABILITY_MAP)) {
    if (skill.toLowerCase() === normalized) {
      return skill;
    }
  }
  return null;
}

function parseAbilityScoreList(
  list: unknown,
  target: Record<AbilityKey, number>,
  mode: 'set' | 'add' | 'override',
): void {
  if (!Array.isArray(list)) return;
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const id = Number((entry as { id?: number }).id);
    const val = (entry as { value?: number | null }).value;
    const key = ABILITY_ID_MAP[id];
    if (!key || typeof val !== 'number' || !Number.isFinite(val)) continue;
    if (mode === 'set' || mode === 'override') {
      target[key] = val;
    } else {
      target[key] += val;
    }
  }
}

export function parseDndBeyondPayload(
  rawPayload: unknown,
  playerName?: string,
): { character: Character55e; warnings: string[] } {
  const warnings: string[] = [];
  const root =
    rawPayload && typeof rawPayload === 'object' && 'data' in rawPayload && (rawPayload as any).data
      ? (rawPayload as any).data
      : rawPayload;

  if (!root || typeof root !== 'object' || !('name' in root)) {
    throw new Error('Invalid D&D Beyond character payload: missing character data.');
  }

  const data = root as Record<string, any>;
  const modifiers = collectModifiers(data);

  // 1. Abilities
  const abilities: Record<AbilityKey, number> = {
    str: 10,
    dex: 10,
    con: 10,
    int: 10,
    wis: 10,
    cha: 10,
  };
  parseAbilityScoreList(data.stats, abilities, 'set');
  parseAbilityScoreList(data.bonusStats, abilities, 'add');

  for (const mod of modifiers) {
    if (!mod || typeof mod !== 'object') continue;
    const subType = String(mod.subType ?? '').toLowerCase();
    const key = MODIFIER_STAT_SUBTYPE_MAP[subType];
    const value = Number(mod.fixedValue ?? mod.value ?? 0);
    if (key && mod.type === 'bonus' && Number.isFinite(value)) {
      abilities[key] += value;
    } else if (key && mod.type === 'set' && Number.isFinite(value)) {
      abilities[key] = Math.max(abilities[key], value);
    }
  }
  parseAbilityScoreList(data.overrideStats, abilities, 'override');

  // 2. Classes & Level
  const classes: CharacterClassEntry[] = [];
  if (Array.isArray(data.classes)) {
    for (const c of data.classes) {
      if (!c || typeof c !== 'object') continue;
      const name = String(c.definition?.name ?? 'Adventurer');
      const subclass = c.subclassDefinition?.name ? String(c.subclassDefinition.name) : undefined;
      const level = Math.max(1, Number(c.level ?? 1));
      classes.push({ name, subclass, level });
    }
  }
  if (classes.length === 0) {
    classes.push({ name: 'Adventurer', level: Math.max(1, Number(data.level ?? 1)) });
    warnings.push('No class array found; defaulted to Adventurer.');
  }
  const totalLevel = classes.reduce((sum, c) => sum + c.level, 0);
  const pb = proficiencyBonusForLevel(totalLevel);

  // 3. Species & Background
  const species = String(data.race?.fullName || data.race?.baseName || 'Human');
  const background = String(data.background?.definition?.name || 'Adventurer');

  // 4. HP
  const conMod = abilityMod(abilities.con);
  const baseHp = Number(data.baseHitPoints ?? 10);
  const bonusHp = Number(data.bonusHitPoints ?? 0);
  const removedHp = Number(data.removedHitPoints ?? 0);
  const tempHp = Math.max(0, Number(data.temporaryHitPoints ?? 0));
  const computedMaxHp =
    typeof data.overrideHitPoints === 'number' && data.overrideHitPoints > 0
      ? data.overrideHitPoints
      : Math.max(1, baseHp + conMod * totalLevel + bonusHp);
  const currentHp = Math.max(0, Math.min(computedMaxHp, computedMaxHp - removedHp));

  // 5. Saving throws, skills, AC bonuses, speed, initiative bonuses
  const savingThrowProficiencies = new Set<AbilityKey>();
  const skillProficiencies = new Set<string>();
  const skillExpertise = new Set<string>();
  let acBonus = 0;
  let initiativeExtra = 0;
  let speedFt = Number(data.race?.weightSpeeds?.normal?.walk ?? 30) || 30;

  for (const mod of modifiers) {
    if (!mod || typeof mod !== 'object') continue;
    const type = String(mod.type ?? '').toLowerCase();
    const subType = String(mod.subType ?? '').toLowerCase();
    const val = Number(mod.fixedValue ?? mod.value ?? 0);

    if (type === 'proficiency') {
      if (subType.endsWith('-saving-throws')) {
        const ab = subType.replace('-saving-throws', '').slice(0, 3) as AbilityKey;
        if (ab in abilities) savingThrowProficiencies.add(ab);
      } else {
        const skill = normalizeSkillName(subType);
        if (skill) skillProficiencies.add(skill);
      }
    } else if (type === 'expertise') {
      const skill = normalizeSkillName(subType);
      if (skill) {
        skillProficiencies.add(skill);
        skillExpertise.add(skill);
      }
    } else if (type === 'bonus' && Number.isFinite(val)) {
      if (subType === 'armor-class') acBonus += val;
      if (subType === 'initiative') initiativeExtra += val;
      if (subType === 'speed') speedFt += val;
    }
  }

  // 6. Inventory, AC, Weapons
  const inventory: InventoryItem55e[] = [];
  const weapons: Weapon55e[] = [];
  let armorBaseAc: number | null = null;
  let armorDexCap: number | null = null;
  let shieldAc = 0;

  const dexMod = abilityMod(abilities.dex);
  const strMod = abilityMod(abilities.str);

  if (Array.isArray(data.inventory)) {
    for (const item of data.inventory) {
      if (!item || typeof item !== 'object' || !item.definition) continue;
      const def = item.definition as Record<string, any>;
      const itemName = String(def.name ?? 'Item');
      const qty = Math.max(1, Number(item.quantity ?? 1));
      const filterType = String(def.filterType ?? def.type ?? '').toLowerCase();
      const equipped = Boolean(item.equipped);
      const isPotion = itemName.toLowerCase().includes('potion');

      inventory.push({
        name: itemName,
        quantity: qty,
        isConsumable: isPotion || filterType.includes('potion') || filterType.includes('scroll'),
        bonusActionUsable: isPotion,
      });

      if (equipped && (filterType.includes('armor') || typeof def.armorClass === 'number')) {
        const acVal = Number(def.armorClass ?? 0);
        const armorTypeId = Number(def.armorTypeId ?? 0);
        if (armorTypeId === 4 || itemName.toLowerCase().includes('shield')) {
          shieldAc = Math.max(shieldAc, acVal || 2);
        } else if (acVal > 0) {
          if (armorTypeId === 1) {
            armorBaseAc = acVal;
            armorDexCap = null;
          } else if (armorTypeId === 2) {
            armorBaseAc = acVal;
            armorDexCap = 2;
          } else if (armorTypeId === 3) {
            armorBaseAc = acVal;
            armorDexCap = 0;
          } else {
            armorBaseAc = acVal;
            armorDexCap = 2;
          }
        }
      }

      const isWeapon =
        filterType.includes('weapon') ||
        (def.damage && typeof def.damage === 'object' && def.damage.diceString);
      if (isWeapon && (equipped || weapons.length < 3)) {
        const props: string[] = Array.isArray(def.properties)
          ? def.properties.map((p: any) => String(p?.name ?? p)).filter(Boolean)
          : [];
        const isFinesse = props.some((p) => p.toLowerCase().includes('finesse'));
        const isRanged =
          String(def.attackType ?? '').toLowerCase() === 'ranged' ||
          Number(def.range ?? 5) > 10 ||
          itemName.toLowerCase().includes('bow');
        const atkMod = isRanged ? dexMod : isFinesse ? Math.max(strMod, dexMod) : strMod;
        const diceStr = String(def.damage?.diceString ?? '1d6');
        const modStr = atkMod > 0 ? `+${atkMod}` : atkMod < 0 ? `${atkMod}` : '';

        weapons.push({
          name: itemName,
          attackBonus: atkMod + pb,
          damageDice: `${diceStr}${modStr}`,
          damageType: String(def.damageType ?? def.damage?.type ?? 'Slashing'),
          properties: props,
          mastery: inferWeaponMastery(itemName),
          rangeFt: Number(def.range ?? (isRanged ? 80 : 5)),
        });
      }
    }
  }

  let computedAc = 10 + dexMod;
  if (armorBaseAc !== null) {
    const cappedDex = armorDexCap === null ? dexMod : Math.min(dexMod, armorDexCap);
    computedAc = armorBaseAc + cappedDex;
  } else {
    const hasBarbarian = classes.some((c) => c.name.toLowerCase().includes('barbarian'));
    const hasMonk = classes.some((c) => c.name.toLowerCase().includes('monk'));
    if (hasBarbarian) {
      computedAc = Math.max(computedAc, 10 + dexMod + conMod);
    }
    if (hasMonk && shieldAc === 0) {
      computedAc = Math.max(computedAc, 10 + dexMod + abilityMod(abilities.wis));
    }
  }
  computedAc += shieldAc + acBonus;

  // 7. Spells & Slots
  const spells: Spell55e[] = [];
  const seenSpells = new Set<string>();
  const spellSources: any[] = [];
  if (data.spells && typeof data.spells === 'object') {
    for (const key of ['class', 'race', 'feat', 'item']) {
      if (Array.isArray(data.spells[key])) {
        spellSources.push(...data.spells[key]);
      }
    }
  }
  if (Array.isArray(data.classSpells)) {
    for (const cs of data.classSpells) {
      if (Array.isArray(cs?.spells)) {
        spellSources.push(...cs.spells);
      }
    }
  }

  for (const s of spellSources) {
    const def = s?.definition;
    if (!def?.name) continue;
    const name = String(def.name);
    if (seenSpells.has(name.toLowerCase())) continue;
    seenSpells.add(name.toLowerCase());

    const actType = Number(def.activation?.activationType ?? 1);
    const castingTime: Spell55e['castingTime'] =
      actType === 3 ? 'bonus_action' : actType === 4 ? 'reaction' : actType === 1 ? 'action' : 'other';
    const lowerName = name.toLowerCase();
    const reactionTrigger = Object.entries(REACTION_SPELL_TRIGGERS).find(([k]) =>
      lowerName.includes(k),
    )?.[1];

    spells.push({
      name,
      level: Number(def.level ?? 0),
      castingTime,
      concentration: Boolean(def.concentration),
      summary: stripHtml(def.description).slice(0, 180) || `${def.school ?? 'Spell'} (Level ${def.level ?? 0})`,
      reactionTrigger,
    });
  }

  const spellSlots: Record<string, { max: number; used: number }> = {};
  if (Array.isArray(data.spellSlots)) {
    data.spellSlots.forEach((slot: any, idx: number) => {
      const levelKey = String(slot?.level ?? idx + 1);
      const max = Number(slot?.available ?? 0);
      const used = Number(slot?.used ?? 0);
      if (max > 0) {
        spellSlots[levelKey] = { max, used: Math.min(max, Math.max(0, used)) };
      }
    });
  }

  // 8. Features (Bonus Actions, Reactions, Passives)
  const features: Feature55e[] = [];
  const seenFeatures = new Set<string>();
  const addFeature = (f: Feature55e) => {
    const key = f.name.toLowerCase();
    if (seenFeatures.has(key)) return;
    seenFeatures.add(key);
    features.push(f);
  };

  if (Array.isArray(data.classes)) {
    for (const cls of data.classes) {
      const classFeatures = Array.isArray(cls?.classFeatures) ? cls.classFeatures : [];
      for (const cf of classFeatures) {
        const def = cf?.definition;
        if (!def?.name) continue;
        const fname = String(def.name);
        const lower = fname.toLowerCase();
        const baMatch = BONUS_ACTION_FEATURE_KEYWORDS.find((k) => lower.includes(k.keyword));
        const rxMatch = REACTION_FEATURE_KEYWORDS.find((k) => lower.includes(k.keyword));

        if (baMatch) {
          addFeature({
            name: fname,
            actionType: 'bonus_action',
            summary: baMatch.summary,
          });
        } else if (rxMatch) {
          addFeature({
            name: fname,
            actionType: 'reaction',
            summary: rxMatch.summary,
            reactionTrigger: rxMatch.trigger,
          });
        } else if (features.length < 10) {
          addFeature({
            name: fname,
            actionType: 'passive',
            summary: stripHtml(def.snippet || def.description).slice(0, 140) || 'Class feature',
          });
        }
      }
    }
  }

  for (const sp of spells) {
    if (sp.castingTime === 'bonus_action') {
      addFeature({
        name: `${sp.name} (Spell)`,
        actionType: 'bonus_action',
        summary: sp.summary,
      });
    } else if (sp.castingTime === 'reaction') {
      addFeature({
        name: `${sp.name} (Spell)`,
        actionType: 'reaction',
        summary: sp.summary,
        reactionTrigger: sp.reactionTrigger ?? 'attack_hit',
      });
    }
  }

  addFeature({
    name: 'Opportunity Attack',
    actionType: 'reaction',
    summary: 'Make a melee attack when a hostile creature leaves your reach.',
    reactionTrigger: 'leaves_reach',
  });

  if (weapons.length === 0) {
    weapons.push({
      name: 'Unarmed Strike',
      attackBonus: strMod + pb,
      damageDice: `1+${strMod}`,
      damageType: 'Bludgeoning',
      properties: [],
      rangeFt: 5,
    });
    warnings.push('No equipped weapons found; added Unarmed Strike fallback.');
  }

  const now = new Date().toISOString();
  const characterId = `ddb-${data.id ?? crypto.randomUUID()}`;

  return {
    character: {
      id: characterId,
      name: String(data.name),
      playerName: playerName?.trim() || String(data.username || 'Player'),
      source: 'dndbeyond',
      dndBeyondId: data.id ? String(data.id) : undefined,
      species,
      background,
      classes,
      level: totalLevel,
      abilities,
      proficiencyBonus: pb,
      maxHp: computedMaxHp,
      currentHp,
      tempHp,
      ac: computedAc,
      speedFt,
      initiativeBonus: dexMod + initiativeExtra,
      savingThrowProficiencies: Array.from(savingThrowProficiencies),
      skillProficiencies: Array.from(skillProficiencies),
      skillExpertise: Array.from(skillExpertise),
      weapons,
      spells,
      spellSlots,
      features,
      inventory,
      heroicInspiration: Boolean(data.inspiration),
      notes: `Imported from D&D Beyond${data.id ? ` (#${data.id})` : ''}.`,
      createdAt: now,
      updatedAt: now,
    },
    warnings,
  };
}
