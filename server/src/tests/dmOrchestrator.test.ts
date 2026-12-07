import assert from 'node:assert/strict';
import test from 'node:test';
import { PREMADE_CHARACTERS, type Campaign } from '@road-trip-dm/shared';
import { createEmptyCombatState, startCombat } from '../combatEngine.js';
import { DEFAULT_SETTINGS } from '../db.js';
import {
  applyDmGuardrails,
  ensureNextSpeakerPrompt,
  normalizeEnemyTemplates,
  processPlayerTurn,
} from '../dmOrchestrator.js';

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
  const now = new Date().toISOString();
  return {
    id: 'camp-test-1',
    title: "The Old King's Road",
    adventureId: 'adv-old-kings-road',
    premise: 'Escort a merchant wagon down a goblin-haunted frontier road.',
    tone: 'Heroic Fantasy',
    partyCharacterIds: [PREMADE_CHARACTERS[0].id, PREMADE_CHARACTERS[1].id],
    currentScene: 'An overturned cart blocks the misty road ahead.',
    location: "The King's Highway",
    questLog: ['Escort the caravan to Oakhaven.'],
    combat: createEmptyCombatState(),
    summaryRecap: '',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('applyDmGuardrails injects start_combat with normalized enemies when narration signals initiative', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const campaign = makeCampaign();

  const guarded = applyDmGuardrails({
    campaign,
    party,
    speakerName: party[0].name,
    transcript: 'We rush forward toward the overturned cart.',
    spokenText: 'Goblins burst from the ditch with bows drawn! Roll for initiative!',
    actions: [],
  });

  assert.equal(guarded.length, 1);
  assert.equal(guarded[0].type, 'start_combat');
  assert.ok(Array.isArray(guarded[0].enemies) && guarded[0].enemies.length > 0);
  for (const enemy of guarded[0].enemies!) {
    assert.ok(enemy.name.length > 0);
    assert.ok(enemy.maxHp > 0);
    assert.ok(enemy.ac > 0);
    assert.equal(typeof enemy.initiativeBonus, 'number');
    assert.equal(typeof enemy.attackBonus, 'number');
  }
});

test('applyDmGuardrails injects roll_attack in active combat when LLM omits actions on an attack', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const started = startCombat(
    party,
    [
      {
        name: 'Goblin Raider',
        maxHp: 12,
        ac: 14,
        speedFt: 30,
        initiativeBonus: -5,
        attackBonus: 4,
        damageDice: '1d6+2',
      },
    ],
    { manualInitiatives: { [party[0].name]: 20, [party[1].name]: 18 } },
  );
  const campaign = makeCampaign({ combat: started.combat });

  const guarded = applyDmGuardrails({
    campaign,
    party,
    speakerName: party[0].name,
    transcript: `I swing my ${party[0].weapons[0]?.name ?? 'sword'} at the Goblin Raider!`,
    spokenText: 'Steel flashes toward the goblin.',
    actions: [],
  });

  assert.equal(guarded.length, 1);
  assert.equal(guarded[0].type, 'roll_attack');
  assert.equal(guarded[0].attackerName, party[0].name);
  assert.equal(guarded[0].targetName, 'Goblin Raider');
});

test('applyDmGuardrails injects roll_check when a skill check is requested without server actions', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const campaign = makeCampaign();

  const guarded = applyDmGuardrails({
    campaign,
    party,
    speakerName: party[1].name,
    transcript: 'I listen closely at the tree line.',
    spokenText: 'The fog muffles every twig snap. Make a Perception check.',
    actions: [],
  });

  assert.equal(guarded.length, 1);
  assert.equal(guarded[0].type, 'roll_check');
  assert.equal(guarded[0].characterName, party[1].name);
  assert.equal(guarded[0].skill, 'Perception');
});

test('normalizeEnemyTemplates fills valid numeric defaults for partial enemy objects', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const normalized = normalizeEnemyTemplates(
    [{ name: 'Shadow Stalker' }],
    party,
  );

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].name, 'Shadow Stalker');
  assert.ok(normalized[0].maxHp > 0);
  assert.ok(normalized[0].ac >= 12);
  assert.equal(normalized[0].speedFt, 30);
  assert.equal(normalized[0].initiativeBonus, 2);
  assert.ok(normalized[0].attackBonus >= 3);
  assert.ok(normalized[0].damageDice.length > 0);
});

test('ensureNextSpeakerPrompt addresses active player in combat and rotates out of combat when omitted', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const started = startCombat(
    party,
    [
      {
        name: 'Bandit',
        maxHp: 11,
        ac: 13,
        speedFt: 30,
        initiativeBonus: -10,
        attackBonus: 4,
        damageDice: '1d6+2',
      },
    ],
    { manualInitiatives: { [party[0].name]: 20, [party[1].name]: 15 } },
  );

  const inCombatCampaign = makeCampaign({ combat: started.combat });
  const combatPrompt = ensureNextSpeakerPrompt(
    'Arrows thud into the wagon wheel.',
    inCombatCampaign,
    party,
    party[1].name,
  );
  assert.ok(combatPrompt.includes(party[0].name));
  assert.ok(combatPrompt.includes('your turn'));

  const outOfCombatCampaign = makeCampaign();
  const rotatedPrompt = ensureNextSpeakerPrompt(
    'A lantern swings beside the bridge.',
    outOfCombatCampaign,
    party,
    party[0].name,
  );
  assert.ok(rotatedPrompt.includes(party[1].name));
  assert.ok(rotatedPrompt.includes('?'));
});

test('processPlayerTurn starting combat rolls initiative, orders playerMsg before dmMsg, and avoids premature unusedEconomy', async () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const campaign = makeCampaign();

  const res = await processPlayerTurn({
    campaign,
    party,
    history: [],
    settings: { ...DEFAULT_SETTINGS, provider: 'demo' },
    speakerName: party[0].name,
    transcript: 'I charge and attack the ambushers!',
  });

  assert.equal(res.campaign.combat.active, true);
  assert.ok(res.rolls.length >= 3);
  assert.equal(res.extraMessages.length, 1);
  assert.equal(res.extraMessages[0].role, 'player');
  assert.equal(res.message.role, 'dm');
  assert.ok(res.message.content.includes('Initiative is rolled'));
  assert.equal(res.unusedEconomy, null);
});

test('mission question in offline/demo mode answers with campaign premise and questLog instead of brush fallback', async () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const campaign = makeCampaign();

  const res = await processPlayerTurn({
    campaign,
    party,
    history: [],
    settings: { ...DEFAULT_SETTINGS, provider: 'demo' },
    speakerName: 'Party',
    transcript: 'What are we actually doing here? Do we have a mission?',
  });

  assert.ok(res.message.content.includes(campaign.premise));
  assert.ok(res.message.content.includes(campaign.questLog[0]));
  assert.equal(res.message.content.includes('wind rustles the brush'), false);
});

test('applyDmGuardrails detects stealthily synonym and resolves named character when speakerName is Party', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const secondFirstName = party[1].name.split(' ')[0];
  const campaign = makeCampaign();

  const guarded = applyDmGuardrails({
    campaign,
    party,
    speakerName: 'Party',
    transcript: `${secondFirstName} will continue to move stealthily towards the fanatic.`,
    spokenText: `${secondFirstName} creeps along the cracked stone.`,
    actions: [],
  });

  assert.equal(guarded.length, 1);
  assert.equal(guarded[0].type, 'roll_check');
  assert.equal(guarded[0].skill, 'Stealth');
  assert.equal(guarded[0].characterName, party[1].name);
});

test('processPlayerTurn places roll outcome before final player prompt', async () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const campaign = makeCampaign();

  const res = await processPlayerTurn({
    campaign,
    party,
    history: [],
    settings: { ...DEFAULT_SETTINGS, provider: 'demo' },
    speakerName: 'Party',
    transcript: `${party[1].name.split(' ')[0]} checks Perception along the ridge.`,
  });

  const rollIdx = res.message.content.indexOf('rolled');
  const promptIdx = res.message.content.toLowerCase().lastIndexOf('what do you do?');
  assert.ok(rollIdx >= 0);
  assert.ok(promptIdx > rollIdx);
});

test('applyDmGuardrails prepends start_combat ahead of roll_attack on third-person out-of-combat attack', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const firstFirst = party[0].name.split(' ')[0];
  const campaign = makeCampaign();

  const guarded = applyDmGuardrails({
    campaign,
    party,
    speakerName: 'Party',
    transcript: `${firstFirst} attacks with an unarmed strike.`,
    spokenText: `${party[0].name} swings at the cult fanatic.`,
    actions: [
      {
        type: 'roll_attack',
        attackerName: party[0].name,
        targetName: 'Storm Cult Fanatic',
        weaponName: 'Unarmed Strike',
      },
    ],
  });

  assert.equal(guarded.length, 2);
  assert.equal(guarded[0].type, 'start_combat');
  assert.equal(guarded[1].type, 'roll_attack');
});

test('applyDmGuardrails strips premature advance_turn when active player has unspent Bonus Action or Movement', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const started = startCombat(
    party,
    [
      {
        name: 'Storm Cult Fanatic',
        maxHp: 45,
        ac: 14,
        speedFt: 30,
        initiativeBonus: -10,
        attackBonus: 6,
        damageDice: '2d8+3',
      },
    ],
    { manualInitiatives: { [party[0].name]: 20, [party[1].name]: 15 } },
  );
  const campaign = makeCampaign({ combat: started.combat });

  const guarded = applyDmGuardrails({
    campaign,
    party,
    speakerName: party[0].name,
    transcript: `${party[0].name} attacks the fanatic!`,
    spokenText: 'The blow lands solidly.',
    actions: [
      {
        type: 'roll_attack',
        attackerName: party[0].name,
        targetName: 'Storm Cult Fanatic',
      },
      { type: 'advance_turn' },
    ],
  });

  assert.equal(guarded.some((a) => a.type === 'advance_turn'), false);
  assert.equal(guarded.some((a) => a.type === 'roll_attack'), true);
});

test('processPlayerTurn with third-person out-of-combat attack rolls Initiative and respects turn order/economy', async () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const firstFirst = party[0].name.split(' ')[0];
  const campaign = makeCampaign();

  const res = await processPlayerTurn({
    campaign,
    party,
    history: [],
    settings: { ...DEFAULT_SETTINGS, provider: 'demo' },
    speakerName: 'Party',
    transcript: `${firstFirst} attacks with an unarmed strike.`,
  });

  assert.equal(res.campaign.combat.active, true);
  assert.ok(res.rolls.some((r) => r.label === 'Initiative'));
  assert.ok(res.message.content.includes('Initiative is rolled'));
  const active = res.campaign.combat.combatants[res.campaign.combat.turnIndex];
  if (active.isPlayer && active.turnEconomy.actionUsed) {
    assert.ok(res.unusedEconomy?.hasUnused);
  }
});
