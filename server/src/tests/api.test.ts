import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../app.js';
import { createDatabase } from '../db.js';

async function startTestServer() {
  const db = await createDatabase({ dbPath: ':memory:' });
  const app = createApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await db.close();
    },
  };
}

test('Full API lifecycle: health, premades, D&D Beyond JSON import, combat turn economy, reaction, and resume recap', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    // 1. Health & seeded premades
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { status: string; storage: string };
    assert.equal(health.status, 'ok');
    assert.equal(health.storage, 'sqlite');

    const charsRes = await fetch(`${baseUrl}/api/characters`);
    const charsData = (await charsRes.json()) as { characters: any[] };
    assert.equal(charsData.characters.length, 5);

    const advRes = await fetch(`${baseUrl}/api/adventures`);
    const advData = (await advRes.json()) as { adventures: { recommendedLevel: number }[] };
    assert.deepEqual(
      advData.adventures.map((a) => a.recommendedLevel),
      [1, 3, 5, 6, 8, 9],
    );

    // 2. D&D Beyond Raw JSON Import
    const importRes = await fetch(`${baseUrl}/api/characters/import-dndbeyond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerName: 'Co-Pilot',
        rawJson: {
          data: {
            id: 777111,
            name: 'Aria Torchbearer',
            baseHitPoints: 20,
            stats: [
              { id: 1, value: 14 },
              { id: 2, value: 14 },
              { id: 3, value: 12 },
              { id: 4, value: 10 },
              { id: 5, value: 13 },
              { id: 6, value: 16 },
            ],
            classes: [{ level: 3, definition: { name: 'Paladin' }, classFeatures: [] }],
            inventory: [
              {
                equipped: true,
                quantity: 1,
                definition: {
                  name: 'Longsword',
                  filterType: 'Weapon',
                  damage: { diceString: '1d8' },
                  damageType: 'Slashing',
                },
              },
            ],
          },
        },
      }),
    });
    assert.equal(importRes.status, 201);
    const imported = (await importRes.json()) as { character: any };
    assert.equal(imported.character.name, 'Aria Torchbearer');
    assert.equal(imported.character.weapons[0].mastery, 'Sap');

    // 3. Create & Start Campaign
    const campRes = await fetch(`${baseUrl}/api/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adventureId: 'adv-old-kings-road',
        partyCharacterIds: ['premade-bram-ironvein', 'premade-lyra-starwhisper'],
      }),
    });
    assert.equal(campRes.status, 201);
    const { campaign } = (await campRes.json()) as { campaign: any };

    const startRes = await fetch(`${baseUrl}/api/campaigns/${campaign.id}/start`, {
      method: 'POST',
    });
    assert.equal(startRes.status, 200);
    const started = (await startRes.json()) as { message: any };
    assert.ok(started.message.content.includes('Your mission:'));
    assert.ok(started.message.content.includes('What do you do?'));

    // 4. Trigger combat via voice utterance
    const turn1Res = await fetch(`${baseUrl}/api/campaigns/${campaign.id}/turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        speakerName: 'Bram Ironvein',
        transcript: 'I charge the barricade and attack the goblins!',
      }),
    });
    assert.equal(turn1Res.status, 200);
    const turn1 = (await turn1Res.json()) as { campaign: any; rolls: any[] };
    assert.equal(turn1.campaign.combat.active, true);
    assert.ok(turn1.rolls.length >= 3); // Initiative rolled for party + enemies

    // 5. If active combatant is a player, take an attack action and verify unused Bonus Action follow-up
    const activeComb = turn1.campaign.combat.combatants[turn1.campaign.combat.turnIndex];
    if (activeComb.isPlayer) {
      const atkRes = await fetch(`${baseUrl}/api/campaigns/${campaign.id}/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          speakerName: activeComb.name,
          transcript: 'I attack Goblin Raider with my weapon',
        }),
      });
      const atkData = (await atkRes.json()) as { message: any; unusedEconomy: any };
      assert.ok(atkData.unusedEconomy?.hasUnused);
      assert.ok(
        atkData.message.content.includes('Bonus Action') ||
          atkData.message.content.includes('Movement'),
      );

      // 6. Explicitly end turn so enemies act
      const endRes = await fetch(`${baseUrl}/api/campaigns/${campaign.id}/combat/end-turn`, {
        method: 'POST',
      });
      assert.equal(endRes.status, 200);
    }

    // 7. Resume drive with "Previously on..." spoken recap
    const resumeRes = await fetch(`${baseUrl}/api/campaigns/${campaign.id}/resume`, {
      method: 'POST',
    });
    assert.equal(resumeRes.status, 200);
    const resumed = (await resumeRes.json()) as { recapMessage: any };
    assert.ok(resumed.recapMessage.content.startsWith('Previously on'));
  } finally {
    await close();
  }
});
