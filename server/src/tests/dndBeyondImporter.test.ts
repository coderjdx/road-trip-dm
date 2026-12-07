import assert from 'node:assert/strict';
import test from 'node:test';
import { extractCharacterId, parseDndBeyondPayload } from '../dndBeyondImporter.js';

test('extractCharacterId handles full URLs, short ddb.ac URLs, and raw IDs', () => {
  assert.equal(extractCharacterId('https://www.dndbeyond.com/characters/123456789'), '123456789');
  assert.equal(
    extractCharacterId('https://www.dndbeyond.com/profile/HeroUser/characters/98765432'),
    '98765432',
  );
  assert.equal(extractCharacterId('https://ddb.ac/characters/55544433/abcXYZ'), '55544433');
  assert.equal(extractCharacterId('11223344'), '11223344');
  assert.equal(extractCharacterId('https://example.com/not-ddb'), null);
});

test('parseDndBeyondPayload parses stats, modifiers, HP, AC, weapons with 5.5e mastery, spells, and bonus/reactions', () => {
  const samplePayload = {
    success: true,
    data: {
      id: 99887766,
      name: 'Kaelen Swiftblade',
      username: 'DriverOne',
      inspiration: true,
      baseHitPoints: 24,
      bonusHitPoints: 3,
      removedHitPoints: 4,
      temporaryHitPoints: 2,
      stats: [
        { id: 1, value: 10 },
        { id: 2, value: 16 },
        { id: 3, value: 14 },
        { id: 4, value: 12 },
        { id: 5, value: 13 },
        { id: 6, value: 10 },
      ],
      bonusStats: [{ id: 2, value: 2 }],
      overrideStats: [],
      race: { fullName: 'High Elf', weightSpeeds: { normal: { walk: 30 } } },
      background: { definition: { name: 'Wayfarer' } },
      classes: [
        {
          level: 4,
          definition: { name: 'Rogue' },
          subclassDefinition: { name: 'Arcane Trickster' },
          classFeatures: [
            { definition: { name: 'Cunning Action', snippet: 'Dash, Disengage, or Hide' } },
          ],
        },
      ],
      modifiers: {
        race: [{ type: 'bonus', subType: 'intelligence-score', fixedValue: 1 }],
        class: [
          { type: 'proficiency', subType: 'dexterity-saving-throws' },
          { type: 'expertise', subType: 'stealth' },
        ],
        background: [],
        item: [],
        feat: [],
        condition: [],
      },
      inventory: [
        {
          equipped: true,
          quantity: 1,
          definition: { name: 'Studded Leather', filterType: 'Armor', armorTypeId: 1, armorClass: 12 },
        },
        {
          equipped: true,
          quantity: 1,
          definition: {
            name: 'Shortsword',
            filterType: 'Weapon',
            range: 5,
            damage: { diceString: '1d6' },
            damageType: 'Piercing',
            properties: [{ name: 'Finesse' }, { name: 'Light' }],
          },
        },
        {
          equipped: false,
          quantity: 2,
          definition: { name: 'Potion of Healing', filterType: 'Potion' },
        },
      ],
      spells: {
        class: [
          {
            definition: {
              name: 'Shield',
              level: 1,
              school: 'Abjuration',
              concentration: false,
              activation: { activationType: 4 },
              description: '<p>+5 AC as a reaction</p>',
            },
          },
          {
            definition: {
              name: 'Misty Step',
              level: 2,
              school: 'Conjuration',
              concentration: false,
              activation: { activationType: 3 },
              description: '<p>Teleport 30 ft</p>',
            },
          },
        ],
      },
      spellSlots: [{ level: 1, available: 3, used: 1 }],
    },
  };

  const { character } = parseDndBeyondPayload(samplePayload, 'Mike');
  assert.equal(character.name, 'Kaelen Swiftblade');
  assert.equal(character.playerName, 'Mike');
  assert.equal(character.level, 4);
  assert.equal(character.abilities.dex, 18);
  assert.equal(character.abilities.int, 13);
  assert.equal(character.maxHp, 24 + 2 * 4 + 3); // 35
  assert.equal(character.currentHp, 31);
  assert.equal(character.ac, 12 + 4); // Studded Leather +4 DEX = 16
  assert.ok(character.skillExpertise.includes('Stealth'));
  assert.equal(character.weapons[0]?.name, 'Shortsword');
  assert.equal(character.weapons[0]?.mastery, 'Vex');
  assert.equal(character.weapons[0]?.attackBonus, 6); // +4 DEX + 2 PB
  assert.ok(character.features.some((f) => f.name === 'Cunning Action' && f.actionType === 'bonus_action'));
  assert.ok(character.features.some((f) => f.name.includes('Shield') && f.actionType === 'reaction'));
  assert.ok(character.inventory.some((i) => i.name === 'Potion of Healing' && i.bonusActionUsable));
});
