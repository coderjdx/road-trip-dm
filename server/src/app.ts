import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import {
  abilityMod,
  PREMADE_CHARACTERS,
  proficiencyBonusForLevel,
  rollD20Test,
  rollDice,
  STARTER_ADVENTURES,
  type Campaign,
  type Character55e,
  type TranscriptMessage,
} from '@road-trip-dm/shared';
import { createEmptyCombatState } from './combatEngine.js';
import type { RoadTripStore } from './db.js';
import {
  buildRecapNarration,
  endCurrentTurn,
  processPlayerTurn,
  resolvePendingReaction,
} from './dmOrchestrator.js';
import {
  extractCharacterId,
  fetchDndBeyondCharacter,
  parseDndBeyondPayload,
} from './dndBeyondImporter.js';
import { synthesizeSpeech, transcribeAudio } from './voiceService.js';

function asyncHandler(
  fn: (req: Request<Record<string, string>>, res: Response) => Promise<void> | void,
) {
  return (req: Request<Record<string, string>>, res: Response) => {
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error('Unhandled API error:', err);
      if (!res.headersSent) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Internal server error',
        });
      }
    });
  };
}

async function maskSettings(db: RoadTripStore) {
  const s = await db.getSettings();
  return {
    provider: s.provider,
    geminiModel: s.geminiModel,
    geminiVoice: s.geminiVoice || 'Charon',
    openaiModel: s.openaiModel,
    voiceMode: s.voiceMode,
    speechInputMode: s.speechInputMode || 'auto',
    wakeWord: s.wakeWord,
    manualRollOverride: s.manualRollOverride,
    ttsRate: s.ttsRate,
    hasGeminiKey: Boolean(s.geminiApiKey),
    hasOpenaiKey: Boolean(s.openaiApiKey),
    envGeminiKeyAvailable: Boolean(process.env.GEMINI_API_KEY),
    envOpenaiKeyAvailable: Boolean(process.env.OPENAI_API_KEY),
  };
}

async function resolvePartyCharacters(
  db: RoadTripStore,
  partyIds: string[],
): Promise<Character55e[]> {
  const loaded = await Promise.all(partyIds.map((id) => db.getCharacter(id)));
  return loaded.filter((ch): ch is Character55e => Boolean(ch));
}

export function createApp(db: RoadTripStore): Express {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      version: '1.0.0',
      storage: db.backendName,
      time: new Date().toISOString(),
    });
  });

  // Characters
  app.get(
    '/api/characters',
    asyncHandler(async (_req, res) => {
      res.json({ characters: await db.listCharacters() });
    }),
  );

  app.get('/api/characters/premades', (_req, res) => {
    res.json({ characters: PREMADE_CHARACTERS });
  });

  app.post(
    '/api/characters',
    asyncHandler(async (req, res) => {
      try {
        const body = req.body ?? {};
        const level = Math.max(1, Math.min(20, Number(body.level ?? 1)));
        const abilities = body.abilities ?? {
          str: 10,
          dex: 10,
          con: 10,
          int: 10,
          wis: 10,
          cha: 10,
        };
        const pb = Number(body.proficiencyBonus ?? proficiencyBonusForLevel(level));
        const now = new Date().toISOString();
        const maxHp = Math.max(1, Number(body.maxHp ?? 10));

        const character: Character55e = {
          id: body.id || `char-${crypto.randomUUID().slice(0, 8)}`,
          name: String(body.name || 'Unnamed Hero').trim(),
          playerName: String(body.playerName || 'Player').trim(),
          source:
            body.source === 'premade' || body.source === 'dndbeyond' ? body.source : 'custom',
          dndBeyondId: body.dndBeyondId,
          species: String(body.species || 'Human'),
          background: String(body.background || 'Adventurer'),
          classes:
            Array.isArray(body.classes) && body.classes.length > 0
              ? body.classes
              : [{ name: String(body.className || 'Fighter'), level }],
          level,
          abilities,
          proficiencyBonus: pb,
          maxHp,
          currentHp: Math.min(maxHp, Math.max(0, Number(body.currentHp ?? maxHp))),
          tempHp: Math.max(0, Number(body.tempHp ?? 0)),
          ac: Math.max(5, Number(body.ac ?? 10 + abilityMod(abilities.dex))),
          speedFt: Math.max(5, Number(body.speedFt ?? 30)),
          initiativeBonus: Number(body.initiativeBonus ?? abilityMod(abilities.dex)),
          savingThrowProficiencies: Array.isArray(body.savingThrowProficiencies)
            ? body.savingThrowProficiencies
            : ['str', 'con'],
          skillProficiencies: Array.isArray(body.skillProficiencies) ? body.skillProficiencies : [],
          skillExpertise: Array.isArray(body.skillExpertise) ? body.skillExpertise : [],
          weapons: Array.isArray(body.weapons) ? body.weapons : [],
          spells: Array.isArray(body.spells) ? body.spells : [],
          spellSlots: body.spellSlots ?? {},
          features:
            Array.isArray(body.features) && body.features.length > 0
              ? body.features
              : [
                  {
                    name: 'Opportunity Attack',
                    actionType: 'reaction',
                    summary: 'Melee strike when a hostile creature leaves your reach.',
                    reactionTrigger: 'leaves_reach',
                  },
                ],
          inventory: Array.isArray(body.inventory) ? body.inventory : [],
          heroicInspiration: Boolean(body.heroicInspiration),
          notes: body.notes,
          createdAt: body.createdAt || now,
          updatedAt: now,
        };

        const saved = await db.upsertCharacter(character);
        res.status(201).json({ character: saved });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid character payload',
        });
      }
    }),
  );

  app.put(
    '/api/characters/:id',
    asyncHandler(async (req, res) => {
      const existing = await db.getCharacter(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Character not found' });
        return;
      }
      const updated = await db.upsertCharacter({ ...existing, ...req.body, id: existing.id });
      res.json({ character: updated });
    }),
  );

  app.delete(
    '/api/characters/:id',
    asyncHandler(async (req, res) => {
      const deleted = await db.deleteCharacter(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Character not found' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  app.post(
    '/api/characters/import-dndbeyond',
    asyncHandler(async (req, res) => {
      try {
        const { urlOrId, rawJson, playerName } = req.body ?? {};
        let payload: unknown;

        if (rawJson) {
          payload = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
        } else if (urlOrId) {
          const charId = extractCharacterId(String(urlOrId));
          if (!charId) {
            res.status(400).json({
              error:
                'Could not extract a numeric D&D Beyond character ID. Paste a link like https://www.dndbeyond.com/characters/12345678 or just the character ID.',
            });
            return;
          }
          payload = await fetchDndBeyondCharacter(charId);
        } else {
          res.status(400).json({ error: 'Provide either urlOrId or rawJson.' });
          return;
        }

        const { character, warnings } = parseDndBeyondPayload(payload, playerName);
        const saved = await db.upsertCharacter(character);
        res.status(201).json({ character: saved, warnings });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to import D&D Beyond character',
        });
      }
    }),
  );

  // Adventures & Campaigns
  app.get('/api/adventures', (_req, res) => {
    res.json({ adventures: STARTER_ADVENTURES });
  });

  app.get(
    '/api/campaigns',
    asyncHandler(async (_req, res) => {
      res.json({ campaigns: await db.listCampaigns() });
    }),
  );

  app.post(
    '/api/campaigns',
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const adventure = STARTER_ADVENTURES.find((a) => a.id === body.adventureId);
      const partyIds: string[] =
        Array.isArray(body.partyCharacterIds) && body.partyCharacterIds.length > 0
          ? body.partyCharacterIds
          : [PREMADE_CHARACTERS[0].id, PREMADE_CHARACTERS[1].id];

      const now = new Date().toISOString();
      const campaign: Campaign = {
        id: `camp-${crypto.randomUUID().slice(0, 8)}`,
        title: String(body.title || adventure?.title || 'Road Trip Quest').trim(),
        adventureId: adventure?.id ?? body.adventureId,
        premise: String(
          body.premise || adventure?.premise || 'An open-road D&D 5.5e adventure for the car.',
        ),
        tone: String(body.tone || adventure?.tone || 'Heroic Fantasy'),
        partyCharacterIds: partyIds,
        currentScene:
          adventure?.openingNarration ||
          String(
            body.startingScene ||
              `You set out along the road toward ${body.startingLocation || 'the frontier'}. Ahead, the path forks near an old milestone. What do you do?`,
          ),
        location: String(
          body.startingLocation || adventure?.startingLocation || 'The King’s Highway',
        ),
        questLog: adventure ? [adventure.questHook] : body.questHook ? [String(body.questHook)] : [],
        combat: createEmptyCombatState(),
        summaryRecap: '',
        createdAt: now,
        updatedAt: now,
      };

      const saved = await db.upsertCampaign(campaign);
      res.status(201).json({ campaign: saved });
    }),
  );

  app.get(
    '/api/campaigns/:id',
    asyncHandler(async (req, res) => {
      const campaign = await db.getCampaign(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }
      const party = await resolvePartyCharacters(db, campaign.partyCharacterIds);
      const messages = await db.listMessages(campaign.id, 120);
      res.json({ campaign, party, messages });
    }),
  );

  app.delete(
    '/api/campaigns/:id',
    asyncHandler(async (req, res) => {
      const ok = await db.deleteCampaign(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  app.post(
    '/api/campaigns/:id/start',
    asyncHandler(async (req, res) => {
      const campaign = await db.getCampaign(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }
      const existingMessages = await db.listMessages(campaign.id, 5);
      if (existingMessages.length > 0) {
        res.json({
          campaign,
          message: existingMessages[existingMessages.length - 1],
          messages: await db.listMessages(campaign.id, 120),
        });
        return;
      }

      const party = await resolvePartyCharacters(db, campaign.partyCharacterIds);
      const partyIntro = party.map((c) => `${c.name} (${c.playerName})`).join(', ');
      const missionIntro =
        campaign.questLog.length > 0 ? `Your mission: ${campaign.questLog[0]}` : '';
      const openingText = `${campaign.currentScene}`;
      const welcomeLead = partyIntro
        ? `Welcome ${partyIntro}, to ${campaign.title}.`
        : `Welcome to ${campaign.title}.`;
      const msg: TranscriptMessage = {
        id: crypto.randomUUID(),
        campaignId: campaign.id,
        role: 'dm',
        speakerName: 'Road Trip DM',
        content: [welcomeLead, missionIntro, openingText].filter(Boolean).join(' '),
        createdAt: new Date().toISOString(),
      };
      await db.addMessage(msg);
      const updated = await db.upsertCampaign({
        ...campaign,
        summaryRecap: openingText,
      });
      res.json({ campaign: updated, message: msg, messages: [msg] });
    }),
  );

  app.post(
    '/api/campaigns/:id/resume',
    asyncHandler(async (req, res) => {
      const campaign = await db.getCampaign(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }
      const party = await resolvePartyCharacters(db, campaign.partyCharacterIds);
      const history = await db.listMessages(campaign.id, 50);
      const recapText = buildRecapNarration(campaign, party, history);
      const recapMsg: TranscriptMessage = {
        id: crypto.randomUUID(),
        campaignId: campaign.id,
        role: 'dm',
        speakerName: 'Road Trip DM',
        content: recapText,
        createdAt: new Date().toISOString(),
      };
      await db.addMessage(recapMsg);
      const updated = await db.upsertCampaign({ ...campaign, summaryRecap: recapText });
      res.json({
        campaign: updated,
        party,
        recapMessage: recapMsg,
        messages: await db.listMessages(campaign.id, 120),
      });
    }),
  );

  app.post(
    '/api/campaigns/:id/turn',
    asyncHandler(async (req, res) => {
      const campaign = await db.getCampaign(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }
      const { speakerName, transcript, manualRollValue } = req.body ?? {};
      if (!transcript || !String(transcript).trim()) {
        res.status(400).json({ error: 'transcript is required' });
        return;
      }

      const party = await resolvePartyCharacters(db, campaign.partyCharacterIds);
      const history = await db.listMessages(campaign.id, 30);
      const settings = await db.getSettings();

      const result = await processPlayerTurn({
        campaign,
        party,
        history,
        settings,
        speakerName,
        transcript: String(transcript).trim(),
        manualRollValue:
          typeof manualRollValue === 'number' ? Number(manualRollValue) : undefined,
      });

      for (const extra of result.extraMessages) {
        await db.addMessage(extra);
      }
      await db.addMessage(result.message);
      const savedCampaign = await db.upsertCampaign(result.campaign);

      res.json({
        message: result.message,
        extraMessages: result.extraMessages,
        campaign: savedCampaign,
        rolls: result.rolls,
        unusedEconomy: result.unusedEconomy,
        pendingReaction: result.pendingReaction,
      });
    }),
  );

  app.post(
    '/api/campaigns/:id/combat/end-turn',
    asyncHandler(async (req, res) => {
      const campaign = await db.getCampaign(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }
      const party = await resolvePartyCharacters(db, campaign.partyCharacterIds);
      const result = endCurrentTurn({ campaign, party });
      for (const msg of result.messages) {
        await db.addMessage(msg);
      }
      const savedCampaign = await db.upsertCampaign(result.campaign);
      res.json({
        messages: result.messages,
        campaign: savedCampaign,
        rolls: result.rolls,
        pendingReaction: result.pendingReaction,
      });
    }),
  );

  app.post(
    '/api/campaigns/:id/combat/reaction',
    asyncHandler(async (req, res) => {
      const campaign = await db.getCampaign(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }
      const { useReaction, reactionChoice, manualRollValue } = req.body ?? {};
      const party = await resolvePartyCharacters(db, campaign.partyCharacterIds);
      const result = resolvePendingReaction({
        campaign,
        party,
        useReaction: Boolean(useReaction),
        reactionChoice: reactionChoice ? String(reactionChoice) : undefined,
        manualRollValue:
          typeof manualRollValue === 'number' ? Number(manualRollValue) : undefined,
      });
      for (const msg of result.messages) {
        await db.addMessage(msg);
      }
      const savedCampaign = await db.upsertCampaign(result.campaign);
      res.json({
        messages: result.messages,
        campaign: savedCampaign,
        rolls: result.rolls,
        pendingReaction: result.pendingReaction,
      });
    }),
  );

  app.post(
    '/api/campaigns/:id/roll',
    asyncHandler(async (req, res) => {
      try {
        const campaign = await db.getCampaign(req.params.id);
        if (!campaign) {
          res.status(404).json({ error: 'Campaign not found' });
          return;
        }
        const { rollerName, label, formula, modifier, advantage, manualNaturalRoll } =
          req.body ?? {};
        const roll = formula
          ? rollDice(String(formula), {
              rollerName: String(rollerName || 'Player'),
              label: String(label || formula),
              advantage,
              manualNaturalRoll:
                typeof manualNaturalRoll === 'number' ? Number(manualNaturalRoll) : undefined,
            })
          : rollD20Test(
              String(rollerName || 'Player'),
              String(label || 'D20 Test'),
              Number(modifier ?? 0),
              {
                advantage,
                manualNaturalRoll:
                  typeof manualNaturalRoll === 'number' ? Number(manualNaturalRoll) : undefined,
              },
            );

        const msg: TranscriptMessage = {
          id: crypto.randomUUID(),
          campaignId: campaign.id,
          role: 'system',
          speakerName: 'Dice Roller',
          content: `${roll.rollerName} rolled ${roll.total} on ${roll.label} (${roll.formula}).`,
          rolls: [roll],
          createdAt: new Date().toISOString(),
        };
        await db.addMessage(msg);
        res.json({ roll, message: msg });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid roll request' });
      }
    }),
  );

  // Settings & Backup
  app.get(
    '/api/settings',
    asyncHandler(async (_req, res) => {
      res.json({ settings: await maskSettings(db) });
    }),
  );

  app.put(
    '/api/settings',
    asyncHandler(async (req, res) => {
      await db.updateSettings(req.body ?? {});
      res.json({ settings: await maskSettings(db) });
    }),
  );

  app.get(
    '/api/backup/export',
    asyncHandler(async (_req, res) => {
      res.json(await db.exportAllData());
    }),
  );

  app.post(
    '/api/backup/import',
    asyncHandler(async (req, res) => {
      const result = await db.importAllData(req.body ?? {});
      res.json(result);
    }),
  );

  // Neural Voice TTS & STT (Gemini / OpenAI)
  app.post(
    '/api/voice/tts',
    asyncHandler(async (req, res) => {
      const { text, voiceName } = req.body ?? {};
      if (!text || !String(text).trim()) {
        res.status(400).json({ error: 'text is required' });
        return;
      }
      const settings = await db.getSettings();
      const result = await synthesizeSpeech(
        String(text),
        settings,
        voiceName ? String(voiceName) : undefined,
      );
      if (!result) {
        res.status(204).end();
        return;
      }
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('X-Voice-Engine', result.engine);
      res.setHeader('Cache-Control', 'no-store');
      res.send(result.buffer);
    }),
  );

  app.post(
    '/api/voice/stt',
    asyncHandler(async (req, res) => {
      const { audioBase64, mimeType } = req.body ?? {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'audioBase64 is required' });
        return;
      }
      const settings = await db.getSettings();
      const result = await transcribeAudio(
        audioBase64,
        typeof mimeType === 'string' ? mimeType : 'audio/webm',
        settings,
      );
      res.json(result);
    }),
  );

  // Production static web build serving (when web/dist exists)
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(path.join(webDistDir, 'index.html'))) {
    app.use(
      express.static(webDistDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'sw.js' || base === 'index.html') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (base === 'manifest.webmanifest') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(webDistDir, 'index.html'));
    });
  }

  return app;
}
