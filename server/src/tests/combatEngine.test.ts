import assert from 'node:assert/strict';
import test from 'node:test';
import { PREMADE_CHARACTERS } from '@road-trip-dm/shared';
import {
  advanceTurn,
  applyHpChange,
  consumeEconomy,
  detectAvailableReactions,
  getUnusedEconomyDetails,
  startCombat,
} from '../combatEngine.js';

test('startCombat applies 2024 Surprise disadvantage on Initiative and sorts descending', () => {
  const party = [PREMADE_CHARACTERS[0], PREMADE_CHARACTERS[1]];
  const { combat } = startCombat(
    party,
    [
      {
        name: 'Goblin Raider',
        maxHp: 10,
        ac: 15,
        speedFt: 30,
        initiativeBonus: 2,
        attackBonus: 4,
        damageDice: '1d6+2',
      },
    ],
    { surprisedNames: ['Bram Ironvein'] },
  );

  assert.equal(combat.active, true);
  assert.equal(combat.round, 1);
  assert.equal(combat.combatants.length, 3);

  const bram = combat.combatants.find((c) => c.name === 'Bram Ironvein');
  assert.equal(bram?.initiativeRolledWithDisadvantage, true);

  for (let i = 1; i < combat.combatants.length; i += 1) {
    assert.ok(combat.combatants[i - 1].initiative >= combat.combatants[i].initiative);
  }
});

test('unused economy prompt detects unused Bonus Action and Movement from character sheet', () => {
  const bram = PREMADE_CHARACTERS[0];
  const { combat } = startCombat([bram], [
    { name: 'Wolf', maxHp: 11, ac: 13, speedFt: 40, initiativeBonus: 2, attackBonus: 4, damageDice: '2d4+2' },
  ]);
  const bramComb = combat.combatants.find((c) => c.name === bram.name)!;
  const afterAction = consumeEconomy(combat, bramComb.id, { action: true });
  const updatedBram = afterAction.combatants.find((c) => c.id === bramComb.id)!;

  const unused = getUnusedEconomyDetails(updatedBram, bram);
  assert.equal(unused.hasUnused, true);
  assert.ok(unused.suggestedBonusActions.some((s) => s.includes('Second Wind')));
  assert.equal(unused.movementRemainingFt, 30);
  assert.ok(unused.followUpPrompt.includes('Bonus Action'));
  assert.ok(unused.followUpPrompt.includes('30 ft of Movement'));
});

test('detectAvailableReactions identifies Shield on attack_hit and Opportunity Attack on leaves_reach', () => {
  const lyra = PREMADE_CHARACTERS[1];
  const bram = PREMADE_CHARACTERS[0];
  const { combat } = startCombat([bram, lyra], [
    { name: 'Goblin', maxHp: 10, ac: 15, speedFt: 30, initiativeBonus: 2, attackBonus: 4, damageDice: '1d6+2' },
  ]);

  const lyraComb = combat.combatants.find((c) => c.name === lyra.name)!;
  const shieldPending = detectAvailableReactions(combat, [bram, lyra], {
    type: 'attack_hit',
    targetCombatantId: lyraComb.id,
    actorName: 'Goblin',
    attackTotal: 16,
    damage: 5,
  });
  assert.ok(shieldPending);
  assert.ok(shieldPending.availableReactions.some((r) => r.includes('Shield')));

  const bramComb = combat.combatants.find((c) => c.name === bram.name)!;
  const oppPending = detectAvailableReactions(combat, [bram, lyra], {
    type: 'leaves_reach',
    targetCombatantId: bramComb.id,
    actorName: 'Goblin',
  });
  assert.ok(oppPending);
  assert.ok(oppPending.availableReactions.some((r) => r.includes('Opportunity Attack')));
});

test('applyHpChange updates bloodied, tempHp, concentration DC, and advanceTurn resets economy', () => {
  const lyra = PREMADE_CHARACTERS[1];
  const { combat } = startCombat([lyra], [
    { name: 'Goblin', maxHp: 10, ac: 15, speedFt: 30, initiativeBonus: 2, attackBonus: 4, damageDice: '1d6+2' },
  ]);
  const lyraComb = combat.combatants.find((c) => c.name === lyra.name)!;
  combat.combatants = combat.combatants.map((c) =>
    c.id === lyraComb.id ? { ...c, tempHp: 3, concentrationSpell: 'Bless' } : c,
  );

  const hpRes = applyHpChange(combat, lyraComb.id, -15); // 3 temp + 12 real -> 8/20 HP (Bloodied)
  assert.equal(hpRes.updatedCombatant?.tempHp, 0);
  assert.equal(hpRes.updatedCombatant?.currentHp, 8);
  assert.equal(hpRes.updatedCombatant?.bloodied, true);
  assert.equal(hpRes.concentrationCheckDc, 10);

  const consumed = consumeEconomy(hpRes.combat, lyraComb.id, {
    action: true,
    bonusAction: true,
    movementFt: 30,
  });
  const after1 = advanceTurn(consumed);
  const after2 = advanceTurn(after1);
  const resetLyra = after2.combatants.find((c) => c.id === lyraComb.id)!;
  assert.equal(resetLyra.turnEconomy.actionUsed, false);
  assert.equal(resetLyra.turnEconomy.bonusActionUsed, false);
  assert.equal(resetLyra.turnEconomy.movementRemainingFt, 30);
});
