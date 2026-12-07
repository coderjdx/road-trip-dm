import type { StarterAdventure } from './types.js';

export const STARTER_ADVENTURES: StarterAdventure[] = [
  {
    id: 'adv-old-kings-road',
    title: "Ambush on the Old King's Road",
    subtitle: 'Caravan escort, misty canyon ambush, and a goblin watchtower',
    recommendedLevels: 'Levels 1–4',
    estimatedDriveMinutes: 25,
    tone: 'Classic Heroic Road-Trip Adventure',
    premise:
      'You are escorting merchant Aldous Vance and his spice wagon north through Redfang Gorge before dusk. Word in town says goblins and wolves have been picking off travelers near the collapsed stone bridge.',
    startingLocation: 'Redfang Gorge — South Bend',
    openingNarration:
      'Mist curls off the mossy walls of Redfang Gorge as the wooden wheels of Aldous Vance’s wagon creak over wet cobblestones. Ahead, two overturned supply crates block the narrow road beneath an overhanging ledge, and the draft horses snort nervously. Aldous grips his reins and whispers, "That barricade wasn’t there two days ago." What do you do?',
    questHook: 'Clear the Redfang Gorge roadblock and recover the stolen caravan ledger from the watchtower.',
    locations: [
      'Redfang Gorge — South Bend',
      'The Overturned Barricade',
      'Ruined Watchtower Courtyard',
    ],
    npcs: ['Aldous Vance (Merchant)', 'Kragga (Goblin Boss)'],
    encounters: [
      {
        id: 'enc-gorge-ambush',
        name: 'Redfang Gorge Ambush',
        triggerKeywords: ['ambush', 'attack', 'goblin', 'barricade', 'charge', 'shoot', 'fight', 'crates'],
        introNarration:
          'Arrows clatter off the cobblestones! Two Goblin Raiders scramble from behind the crates with scimitars drawn, a Goblin Archer takes aim from the ledge, and a snarling Dire Wolf bounds from the mist!',
        enemies: [
          {
            name: 'Goblin Raider',
            maxHp: 10,
            ac: 15,
            speedFt: 30,
            initiativeBonus: 2,
            attackBonus: 4,
            damageDice: '1d6+2',
            statBlockSummary: 'Nimble Escape (Bonus Action Disengage or Hide). Scimitar +4 (1d6+2).',
          },
          {
            name: 'Goblin Archer',
            maxHp: 9,
            ac: 14,
            speedFt: 30,
            initiativeBonus: 2,
            attackBonus: 4,
            damageDice: '1d6+2',
            statBlockSummary: 'Shortbow +4 (1d6+2, 80 ft) from high ledge.',
          },
          {
            name: 'Gorge Wolf',
            maxHp: 11,
            ac: 13,
            speedFt: 40,
            initiativeBonus: 2,
            attackBonus: 4,
            damageDice: '2d4+2',
            statBlockSummary: 'Pack Tactics; Bite +4 (2d4+2, target may fall Prone).',
          },
        ],
      },
    ],
  },
  {
    id: 'adv-whispering-tollhouse',
    title: 'The Whispering Tollhouse',
    subtitle: 'Fog-bound bridge mystery, smugglers, and animated iron sentinels',
    recommendedLevels: 'Levels 2–4',
    estimatedDriveMinutes: 30,
    tone: 'Atmospheric Mystery & Skirmish',
    premise:
      'Rain lashes the lantern-lit stones of Greymere Bridge. Its heavy iron portcullis is locked down, and a voice drifts from the tollhouse window demanding a memory—or blood—as passage.',
    startingLocation: 'Greymere Bridge — Tollhouse Gate',
    openingNarration:
      'Thunder rolls over Greymere River as your lanterns catch the wet iron bars of the tollhouse gate. Inside the stone booth, a pale blue candle flickers by itself, and a rusted speaking-tube rasps: "None cross Greymere without paying the Toll of Truth—or facing the Wardens." Beside the archway, two suits of tarnished plate armor twitch with faint blue sparks. What do you do?',
    questHook: 'Uncover who cursed the Greymere Tollhouse and open the bridge gate.',
    locations: [
      'Greymere Bridge — Tollhouse Gate',
      'The Candlelit Ledger Room',
      'Under-Bridge Smuggler Pier',
    ],
    npcs: ['Magistrate Harrow (Spectral Tollkeeper)', 'Bess (Smuggler Lookout)'],
    encounters: [
      {
        id: 'enc-tollhouse-wardens',
        name: 'Awakened Gate Wardens',
        triggerKeywords: ['attack', 'smash', 'force', 'gate', 'armor', 'warden', 'fight', 'break'],
        introNarration:
          'The blue sparks flare! Both Suits of Animated Armor step off their plinths raising heavy halberds, while a Bandit Crossbowman leans out from the bridge parapet!',
        enemies: [
          {
            name: 'Animated Warden',
            maxHp: 22,
            ac: 16,
            speedFt: 25,
            initiativeBonus: 0,
            attackBonus: 4,
            damageDice: '1d8+2',
            statBlockSummary: 'Construct; Slam/Halberd +4 (1d8+2).',
          },
          {
            name: 'Bridge Bandit',
            maxHp: 11,
            ac: 13,
            speedFt: 30,
            initiativeBonus: 1,
            attackBonus: 3,
            damageDice: '1d8+1',
            statBlockSummary: 'Light Crossbow +3 (1d8+1).',
          },
        ],
      },
    ],
  },
  {
    id: 'adv-cinderfall-mine',
    title: 'Embers of Cinderfall Mine',
    subtitle: 'Dwarven forge rescue against kobolds and elemental fire',
    recommendedLevels: 'Levels 2–5',
    estimatedDriveMinutes: 35,
    tone: 'High-Stakes Dungeon Delve',
    premise:
      'A tremor cracked open an ancient magma vent beneath Cinderfall Mine, trapping three miners inside while scale-clad kobold zealots awakened a fire spirit in the smelter.',
    startingLocation: 'Cinderfall Mine — Upper Smelter',
    openingNarration:
      'Heat shimmers through the soot-stained tunnel of Cinderfall Mine. Ahead, the great dwarven smelter glows orange, casting dancing shadows across mine carts tipped onto their sides. You hear frantic hammering from behind a barred ore-chute—and sharp draconic barks echoing near the crucible. What do you do?',
    questHook: 'Rescue the trapped miners and extinguish the magma cult ritual in the smelter.',
    locations: [
      'Cinderfall Mine — Upper Smelter',
      'Barred Ore-Chute',
      'The Crucible Chamber',
    ],
    npcs: ['Foreman Dagna', 'Ignis-Vok (Kobold Pyromancer)'],
    encounters: [
      {
        id: 'enc-smelter-skirmish',
        name: 'Crucible Skirmish',
        triggerKeywords: ['attack', 'charge', 'kobold', 'mephit', 'smelter', 'fight', 'shoot'],
        introNarration:
          'Two Kobold Dragonshields slam their spears together in warning as a crackling Magma Mephit erupts from the open furnace!',
        enemies: [
          {
            name: 'Kobold Dragonshield',
            maxHp: 16,
            ac: 15,
            speedFt: 30,
            initiativeBonus: 2,
            attackBonus: 4,
            damageDice: '1d6+2',
            statBlockSummary: 'Pack Tactics; Spear +4 (1d6+2).',
          },
          {
            name: 'Magma Mephit',
            maxHp: 18,
            ac: 12,
            speedFt: 30,
            initiativeBonus: 1,
            attackBonus: 3,
            damageDice: '1d6+1',
            statBlockSummary: 'Fiery claws +3 (1d6+1 + 1d4 Fire); Death Burst on 0 HP.',
          },
        ],
      },
    ],
  },
];
