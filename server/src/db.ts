import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Pool } from 'pg';
import {
  PREMADE_CHARACTERS,
  type AppSettings,
  type Campaign,
  type Character55e,
  type TranscriptMessage,
} from '@road-trip-dm/shared';

export function normalizeGeminiModel(model?: string): string {
  const trimmed = model?.trim();
  if (!trimmed || trimmed.startsWith('gemini-2.') || trimmed.startsWith('gemini-1.')) {
    return 'gemini-3.5-flash-lite';
  }
  return trimmed;
}

export const DEFAULT_SETTINGS: AppSettings = {
  provider: 'demo',
  geminiModel: 'gemini-3.5-flash-lite',
  geminiVoice: 'Charon',
  openaiModel: 'gpt-4o-mini',
  voiceMode: 'conversational',
  speechInputMode: 'auto',
  wakeWord: 'hey dm',
  manualRollOverride: false,
  ttsRate: 1.0,
};

export interface BackupExportPayload {
  exportedAt: string;
  characters: Character55e[];
  campaigns: Campaign[];
  messages: TranscriptMessage[];
  settings: AppSettings;
}

export interface BackupImportPayload {
  characters?: Character55e[];
  campaigns?: Campaign[];
  messages?: TranscriptMessage[];
}

export interface BackupImportResult {
  charactersImported: number;
  campaignsImported: number;
  messagesImported: number;
}

export interface RoadTripStore {
  readonly backendName: 'sqlite' | 'postgres';
  init(): Promise<void>;
  listCharacters(): Promise<Character55e[]>;
  getCharacter(id: string): Promise<Character55e | null>;
  upsertCharacter(character: Character55e): Promise<Character55e>;
  deleteCharacter(id: string): Promise<boolean>;
  listCampaigns(): Promise<Campaign[]>;
  getCampaign(id: string): Promise<Campaign | null>;
  upsertCampaign(campaign: Campaign): Promise<Campaign>;
  deleteCampaign(id: string): Promise<boolean>;
  listMessages(campaignId: string, limit?: number): Promise<TranscriptMessage[]>;
  addMessage(message: TranscriptMessage): Promise<TranscriptMessage>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  exportAllData(): Promise<BackupExportPayload>;
  importAllData(payload: BackupImportPayload): Promise<BackupImportResult>;
  close(): Promise<void>;
}

export function shouldUseSslForDatabaseUrl(databaseUrl: string): boolean {
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1';
  } catch {
    return true;
  }
}

export class SqliteRoadTripStore implements RoadTripStore {
  public readonly backendName = 'sqlite' as const;
  public readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const resolvedPath =
      dbPath ?? process.env.DB_PATH ?? path.join(process.cwd(), 'data', 'road-trip-dm.sqlite');

    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    this.db = new DatabaseSync(resolvedPath);
  }

  async init(): Promise<void> {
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

  async listCharacters(): Promise<Character55e[]> {
    const rows = this.db
      .prepare('SELECT data FROM characters ORDER BY updated_at DESC')
      .all() as { data: string }[];
    return rows.map((row) => JSON.parse(row.data) as Character55e);
  }

  async getCharacter(id: string): Promise<Character55e | null> {
    const row = this.db
      .prepare('SELECT data FROM characters WHERE id = ?')
      .get(id) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as Character55e) : null;
  }

  async upsertCharacter(character: Character55e): Promise<Character55e> {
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

  async deleteCharacter(id: string): Promise<boolean> {
    const res = this.db.prepare('DELETE FROM characters WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  async listCampaigns(): Promise<Campaign[]> {
    const rows = this.db
      .prepare('SELECT data FROM campaigns ORDER BY updated_at DESC')
      .all() as { data: string }[];
    return rows.map((row) => JSON.parse(row.data) as Campaign);
  }

  async getCampaign(id: string): Promise<Campaign | null> {
    const row = this.db
      .prepare('SELECT data FROM campaigns WHERE id = ?')
      .get(id) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as Campaign) : null;
  }

  async upsertCampaign(campaign: Campaign): Promise<Campaign> {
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

  async deleteCampaign(id: string): Promise<boolean> {
    this.db.prepare('DELETE FROM messages WHERE campaign_id = ?').run(id);
    const res = this.db.prepare('DELETE FROM campaigns WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  async listMessages(campaignId: string, limit = 100): Promise<TranscriptMessage[]> {
    const rows = this.db
      .prepare(
        `SELECT data FROM (
           SELECT data, created_at FROM messages WHERE campaign_id = ? ORDER BY created_at DESC LIMIT ?
         ) ORDER BY created_at ASC`,
      )
      .all(campaignId, limit) as { data: string }[];
    return rows.map((row) => JSON.parse(row.data) as TranscriptMessage);
  }

  async addMessage(message: TranscriptMessage): Promise<TranscriptMessage> {
    this.db
      .prepare('INSERT INTO messages (id, campaign_id, data, created_at) VALUES (?, ?, ?, ?)')
      .run(message.id, message.campaignId, JSON.stringify(message), message.createdAt);
    return message;
  }

  async getSettings(): Promise<AppSettings> {
    const row = this.db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get('app') as { value: string } | undefined;
    if (!row) {
      return { ...DEFAULT_SETTINGS };
    }
    const merged = { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value) as Partial<AppSettings>) };
    return { ...merged, geminiModel: normalizeGeminiModel(merged.geminiModel) };
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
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

  async exportAllData(): Promise<BackupExportPayload> {
    const messageRows = this.db
      .prepare('SELECT data FROM messages ORDER BY created_at ASC')
      .all() as { data: string }[];
    return {
      exportedAt: new Date().toISOString(),
      characters: await this.listCharacters(),
      campaigns: await this.listCampaigns(),
      messages: messageRows.map((row) => JSON.parse(row.data) as TranscriptMessage),
      settings: {
        ...(await this.getSettings()),
        geminiApiKey: undefined,
        openaiApiKey: undefined,
      },
    };
  }

  async importAllData(payload: BackupImportPayload): Promise<BackupImportResult> {
    let charactersImported = 0;
    let campaignsImported = 0;
    let messagesImported = 0;

    if (Array.isArray(payload.characters)) {
      for (const ch of payload.characters) {
        if (ch && ch.id && ch.name) {
          await this.upsertCharacter(ch);
          charactersImported += 1;
        }
      }
    }
    if (Array.isArray(payload.campaigns)) {
      for (const camp of payload.campaigns) {
        if (camp && camp.id && camp.title) {
          await this.upsertCampaign(camp);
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

  async close(): Promise<void> {
    this.db.close();
  }
}

export class PostgresRoadTripStore implements RoadTripStore {
  public readonly backendName = 'postgres' as const;
  public readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: shouldUseSslForDatabaseUrl(databaseUrl) ? { rejectUnauthorized: false } : false,
      max: 5,
    });
  }

  async init(): Promise<void> {
    await this.pool.query(`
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

    for (const character of PREMADE_CHARACTERS) {
      await this.pool.query(
        'INSERT INTO characters (id, data, updated_at) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
        [character.id, JSON.stringify(character), character.updatedAt],
      );
    }

    await this.pool.query(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
      ['app', JSON.stringify(DEFAULT_SETTINGS)],
    );
  }

  async listCharacters(): Promise<Character55e[]> {
    const res = await this.pool.query<{ data: string }>(
      'SELECT data FROM characters ORDER BY updated_at DESC',
    );
    return res.rows.map((row) => JSON.parse(row.data) as Character55e);
  }

  async getCharacter(id: string): Promise<Character55e | null> {
    const res = await this.pool.query<{ data: string }>(
      'SELECT data FROM characters WHERE id = $1',
      [id],
    );
    return res.rows[0] ? (JSON.parse(res.rows[0].data) as Character55e) : null;
  }

  async upsertCharacter(character: Character55e): Promise<Character55e> {
    const updated: Character55e = {
      ...character,
      updatedAt: new Date().toISOString(),
    };
    await this.pool.query(
      `INSERT INTO characters (id, data, updated_at) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [updated.id, JSON.stringify(updated), updated.updatedAt],
    );
    return updated;
  }

  async deleteCharacter(id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM characters WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async listCampaigns(): Promise<Campaign[]> {
    const res = await this.pool.query<{ data: string }>(
      'SELECT data FROM campaigns ORDER BY updated_at DESC',
    );
    return res.rows.map((row) => JSON.parse(row.data) as Campaign);
  }

  async getCampaign(id: string): Promise<Campaign | null> {
    const res = await this.pool.query<{ data: string }>(
      'SELECT data FROM campaigns WHERE id = $1',
      [id],
    );
    return res.rows[0] ? (JSON.parse(res.rows[0].data) as Campaign) : null;
  }

  async upsertCampaign(campaign: Campaign): Promise<Campaign> {
    const updated: Campaign = {
      ...campaign,
      updatedAt: new Date().toISOString(),
    };
    await this.pool.query(
      `INSERT INTO campaigns (id, data, updated_at) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [updated.id, JSON.stringify(updated), updated.updatedAt],
    );
    return updated;
  }

  async deleteCampaign(id: string): Promise<boolean> {
    await this.pool.query('DELETE FROM messages WHERE campaign_id = $1', [id]);
    const res = await this.pool.query('DELETE FROM campaigns WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async listMessages(campaignId: string, limit = 100): Promise<TranscriptMessage[]> {
    const res = await this.pool.query<{ data: string }>(
      `SELECT data FROM (
         SELECT data, created_at FROM messages WHERE campaign_id = $1 ORDER BY created_at DESC LIMIT $2
       ) sub ORDER BY created_at ASC`,
      [campaignId, limit],
    );
    return res.rows.map((row) => JSON.parse(row.data) as TranscriptMessage);
  }

  async addMessage(message: TranscriptMessage): Promise<TranscriptMessage> {
    await this.pool.query(
      'INSERT INTO messages (id, campaign_id, data, created_at) VALUES ($1, $2, $3, $4)',
      [message.id, message.campaignId, JSON.stringify(message), message.createdAt],
    );
    return message;
  }

  async getSettings(): Promise<AppSettings> {
    const res = await this.pool.query<{ value: string }>(
      'SELECT value FROM settings WHERE key = $1',
      ['app'],
    );
    if (!res.rows[0]) {
      return { ...DEFAULT_SETTINGS };
    }
    const merged = { ...DEFAULT_SETTINGS, ...(JSON.parse(res.rows[0].value) as Partial<AppSettings>) };
    return { ...merged, geminiModel: normalizeGeminiModel(merged.geminiModel) };
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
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
    await this.pool.query(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      ['app', JSON.stringify(next)],
    );
    return next;
  }

  async exportAllData(): Promise<BackupExportPayload> {
    const res = await this.pool.query<{ data: string }>(
      'SELECT data FROM messages ORDER BY created_at ASC',
    );
    return {
      exportedAt: new Date().toISOString(),
      characters: await this.listCharacters(),
      campaigns: await this.listCampaigns(),
      messages: res.rows.map((row) => JSON.parse(row.data) as TranscriptMessage),
      settings: {
        ...(await this.getSettings()),
        geminiApiKey: undefined,
        openaiApiKey: undefined,
      },
    };
  }

  async importAllData(payload: BackupImportPayload): Promise<BackupImportResult> {
    let charactersImported = 0;
    let campaignsImported = 0;
    let messagesImported = 0;

    if (Array.isArray(payload.characters)) {
      for (const ch of payload.characters) {
        if (ch && ch.id && ch.name) {
          await this.upsertCharacter(ch);
          charactersImported += 1;
        }
      }
    }
    if (Array.isArray(payload.campaigns)) {
      for (const camp of payload.campaigns) {
        if (camp && camp.id && camp.title) {
          await this.upsertCampaign(camp);
          campaignsImported += 1;
        }
      }
    }
    if (Array.isArray(payload.messages)) {
      for (const msg of payload.messages) {
        if (msg && msg.id && msg.campaignId) {
          await this.pool.query(
            'INSERT INTO messages (id, campaign_id, data, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
            [msg.id, msg.campaignId, JSON.stringify(msg), msg.createdAt],
          );
          messagesImported += 1;
        }
      }
    }

    return { charactersImported, campaignsImported, messagesImported };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export async function createDatabase(options?: {
  dbPath?: string;
  databaseUrl?: string;
}): Promise<RoadTripStore> {
  const databaseUrl =
    options?.dbPath === ':memory:' ? undefined : options?.databaseUrl ?? process.env.DATABASE_URL;

  if (databaseUrl && databaseUrl.trim().length > 0) {
    const store = new PostgresRoadTripStore(databaseUrl.trim());
    await store.init();
    return store;
  }

  const store = new SqliteRoadTripStore(options?.dbPath);
  await store.init();
  return store;
}
