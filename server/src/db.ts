import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  PREMADE_CHARACTERS,
  type AppSettings,
  type Campaign,
  type Character55e,
  type TranscriptMessage,
} from '@road-trip-dm/shared';

export const DEFAULT_SETTINGS: AppSettings = {
  provider: 'demo',
  geminiModel: 'gemini-2.5-flash',
  openaiModel: 'gpt-4o-mini',
  voiceMode: 'conversational',
  wakeWord: 'hey dm',
  manualRollOverride: false,
  ttsRate: 1.0,
};

export class RoadTripDatabase {
  public readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const resolvedPath =
      dbPath ?? process.env.DB_PATH ?? path.join(process.cwd(), 'data', 'road-trip-dm.sqlite');

    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    this.db = new DatabaseSync(resolvedPath);
    this.initSchema();
    this.seedDefaults();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS characters (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS campaigns (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_messages_campaign ON messages(campaign_id, created_at);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  private seedDefaults(): void {
    const insertChar = this.db.prepare(
      'INSERT OR IGNORE INTO characters (id, data, updated_at) VALUES (?, ?, ?)',
    );
    for (const character of PREMADE_CHARACTERS) {
      insertChar.run(character.id, JSON.stringify(character), character.updatedAt);
    }

    const existingSettings = this.db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get('app') as { value: string } | undefined;

    if (!existingSettings) {
      this.db
        .prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
        .run('app', JSON.stringify(DEFAULT_SETTINGS));
    }
  }

  listCharacters(): Character55e[] {
    const rows = this.db
      .prepare('SELECT data FROM characters ORDER BY updated_at DESC')
      .all() as { data: string }[];
    return rows.map((row) => JSON.parse(row.data) as Character55e);
  }

  getCharacter(id: string): Character55e | null {
    const row = this.db
      .prepare('SELECT data FROM characters WHERE id = ?')
      .get(id) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as Character55e) : null;
  }

  upsertCharacter(character: Character55e): Character55e {
    const updated: Character55e = {
      ...character,
      updatedAt: new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT INTO characters (id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      )
      .run(updated.id, JSON.stringify(updated), updated.updatedAt);
    return updated;
  }

  deleteCharacter(id: string): boolean {
    const res = this.db.prepare('DELETE FROM characters WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  listCampaigns(): Campaign[] {
    const rows = this.db
      .prepare('SELECT data FROM campaigns ORDER BY updated_at DESC')
      .all() as { data: string }[];
    return rows.map((row) => JSON.parse(row.data) as Campaign);
  }

  getCampaign(id: string): Campaign | null {
    const row = this.db
      .prepare('SELECT data FROM campaigns WHERE id = ?')
      .get(id) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as Campaign) : null;
  }

  upsertCampaign(campaign: Campaign): Campaign {
    const updated: Campaign = {
      ...campaign,
      updatedAt: new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT INTO campaigns (id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      )
      .run(updated.id, JSON.stringify(updated), updated.updatedAt);
    return updated;
  }

  deleteCampaign(id: string): boolean {
    this.db.prepare('DELETE FROM messages WHERE campaign_id = ?').run(id);
    const res = this.db.prepare('DELETE FROM campaigns WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  listMessages(campaignId: string, limit = 100): TranscriptMessage[] {
    const rows = this.db
      .prepare(
        `SELECT data FROM (
           SELECT data, created_at FROM messages WHERE campaign_id = ? ORDER BY created_at DESC LIMIT ?
         ) ORDER BY created_at ASC`,
      )
      .all(campaignId, limit) as { data: string }[];
    return rows.map((row) => JSON.parse(row.data) as TranscriptMessage);
  }

  addMessage(message: TranscriptMessage): TranscriptMessage {
    this.db
      .prepare('INSERT INTO messages (id, campaign_id, data, created_at) VALUES (?, ?, ?, ?)')
      .run(message.id, message.campaignId, JSON.stringify(message), message.createdAt);
    return message;
  }

  getSettings(): AppSettings {
    const row = this.db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get('app') as { value: string } | undefined;
    if (!row) {
      return { ...DEFAULT_SETTINGS };
    }
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value) as Partial<AppSettings>) };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const next: AppSettings = {
      ...current,
      ...patch,
      geminiApiKey:
        patch.geminiApiKey === ''
          ? undefined
          : patch.geminiApiKey !== undefined
            ? patch.geminiApiKey
            : current.geminiApiKey,
      openaiApiKey:
        patch.openaiApiKey === ''
          ? undefined
          : patch.openaiApiKey !== undefined
            ? patch.openaiApiKey
            : current.openaiApiKey,
    };
    this.db
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run('app', JSON.stringify(next));
    return next;
  }

  exportAllData(): {
    exportedAt: string;
    characters: Character55e[];
    campaigns: Campaign[];
    messages: TranscriptMessage[];
    settings: AppSettings;
  } {
    const messageRows = this.db
      .prepare('SELECT data FROM messages ORDER BY created_at ASC')
      .all() as { data: string }[];
    return {
      exportedAt: new Date().toISOString(),
      characters: this.listCharacters(),
      campaigns: this.listCampaigns(),
      messages: messageRows.map((row) => JSON.parse(row.data) as TranscriptMessage),
      settings: {
        ...this.getSettings(),
        geminiApiKey: undefined,
        openaiApiKey: undefined,
      },
    };
  }

  importAllData(payload: {
    characters?: Character55e[];
    campaigns?: Campaign[];
    messages?: TranscriptMessage[];
  }): { charactersImported: number; campaignsImported: number; messagesImported: number } {
    let charactersImported = 0;
    let campaignsImported = 0;
    let messagesImported = 0;

    if (Array.isArray(payload.characters)) {
      for (const ch of payload.characters) {
        if (ch && ch.id && ch.name) {
          this.upsertCharacter(ch);
          charactersImported += 1;
        }
      }
    }
    if (Array.isArray(payload.campaigns)) {
      for (const camp of payload.campaigns) {
        if (camp && camp.id && camp.title) {
          this.upsertCampaign(camp);
          campaignsImported += 1;
        }
      }
    }
    if (Array.isArray(payload.messages)) {
      const insertMsg = this.db.prepare(
        'INSERT OR IGNORE INTO messages (id, campaign_id, data, created_at) VALUES (?, ?, ?, ?)',
      );
      for (const msg of payload.messages) {
        if (msg && msg.id && msg.campaignId) {
          insertMsg.run(msg.id, msg.campaignId, JSON.stringify(msg), msg.createdAt);
          messagesImported += 1;
        }
      }
    }

    return { charactersImported, campaignsImported, messagesImported };
  }

  close(): void {
    this.db.close();
  }
}
