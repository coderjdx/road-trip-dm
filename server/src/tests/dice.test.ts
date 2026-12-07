import assert from 'node:assert/strict';
import test from 'node:test';
import { rollD20Test, rollDice } from '@road-trip-dm/shared';

test('rollDice parses standard formulas and calculates totals accurately', () => {
  const r = rollDice('2d6+3', { rollerName: 'Bram', label: 'Greatsword' });
  assert.equal(r.rolls.length, 2);
  assert.equal(r.modifier, 3);
  const sum = r.keptRolls.reduce((a, b) => a + b, 0);
  assert.equal(r.total, sum + 3);
  assert.ok(r.total >= 5 && r.total <= 15);
});

test('rollDice doubles dice count on critical hits', () => {
  const r = rollDice('1d8+4', { critical: true });
  assert.equal(r.rolls.length, 2);
  assert.equal(r.formula, '2d8+4');
  assert.equal(r.modifier, 4);
});

test('rollD20Test handles advantage, disadvantage, and manual roll override', () => {
  const adv = rollD20Test('Vex', 'Stealth', 7, { advantage: 'advantage' });
  assert.equal(adv.rolls.length, 2);
  assert.equal(adv.keptRolls[0], Math.max(adv.rolls[0], adv.rolls[1]));
  assert.equal(adv.total, adv.keptRolls[0] + 7);

  const dis = rollD20Test('Bram', 'Initiative', 2, { advantage: 'disadvantage' });
  assert.equal(dis.rolls.length, 2);
  assert.equal(dis.keptRolls[0], Math.min(dis.rolls[0], dis.rolls[1]));

  const manualCrit = rollD20Test('Bram', 'Attack', 5, { manualNaturalRoll: 20 });
  assert.equal(manualCrit.total, 25);
  assert.equal(manualCrit.isCritical, true);
  assert.equal(manualCrit.isManualOverride, true);
});
