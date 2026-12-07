import type {
  AppSettings,
  Campaign,
  Character55e,
  DiceRollRecord,
  PendingReaction,
  StarterAdventure,
  TranscriptMessage,
} from '@road-trip-dm/shared';

export interface MaskedSettings {
  provider: 'demo' | 'gemini' | 'openai';
  geminiModel: string;
  geminiVoice: string;
  openaiModel: string;
  voiceMode: 'conversational' | 'wake_word';
  speechInputMode: 'auto' | 'browser' | 'ai_mic';
  wakeWord: string;
  manualRollOverride: boolean;
  ttsRate: number;
  hasGeminiKey: boolean;
  hasOpenaiKey: boolean;
  envGeminiKeyAvailable: boolean;
  envOpenaiKeyAvailable: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<{ status: string; version: string }>('/api/health'),

  listCharacters: () => request<{ characters: Character55e[] }>('/api/characters'),
  listPremades: () => request<{ characters: Character55e[] }>('/api/characters/premades'),
  createCharacter: (payload: Partial<Character55e>) =>
    request<{ character: Character55e }>('/api/characters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCharacter: (id: string) =>
    request<{ ok: boolean }>(`/api/characters/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  importDndBeyond: (payload: { urlOrId?: string; rawJson?: string; playerName?: string }) =>
    request<{ character: Character55e; warnings: string[] }>('/api/characters/import-dndbeyond', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAdventures: () => request<{ adventures: StarterAdventure[] }>('/api/adventures'),
  listCampaigns: () => request<{ campaigns: Campaign[] }>('/api/campaigns'),
  createCampaign: (payload: {
    title?: string;
    adventureId?: string;
    premise?: string;
    tone?: string;
    startingLocation?: string;
    startingScene?: string;
    partyCharacterIds: string[];
  }) =>
    request<{ campaign: Campaign }>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCampaign: (id: string) =>
    request<{ campaign: Campaign; party: Character55e[]; messages: TranscriptMessage[] }>(
      `/api/campaigns/${encodeURIComponent(id)}`,
    ),
  deleteCampaign: (id: string) =>
    request<{ ok: boolean }>(`/api/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  startCampaign: (id: string) =>
    request<{ campaign: Campaign; message: TranscriptMessage; messages: TranscriptMessage[] }>(
      `/api/campaigns/${encodeURIComponent(id)}/start`,
      { method: 'POST' },
    ),
  resumeCampaign: (id: string) =>
    request<{
      campaign: Campaign;
      party: Character55e[];
      recapMessage: TranscriptMessage;
      messages: TranscriptMessage[];
    }>(`/api/campaigns/${encodeURIComponent(id)}/resume`, { method: 'POST' }),

  sendTurn: (
    campaignId: string,
    payload: { speakerName?: string; transcript: string; manualRollValue?: number },
  ) =>
    request<{
      message: TranscriptMessage;
      extraMessages: TranscriptMessage[];
      campaign: Campaign;
      rolls: DiceRollRecord[];
      unusedEconomy: { hasUnused: boolean; followUpPrompt: string; suggestedBonusActions: string[] } | null;
      pendingReaction: PendingReaction | null;
    }>(`/api/campaigns/${encodeURIComponent(campaignId)}/turn`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  endTurn: (campaignId: string) =>
    request<{
      messages: TranscriptMessage[];
      campaign: Campaign;
      rolls: DiceRollRecord[];
      pendingReaction: PendingReaction | null;
    }>(`/api/campaigns/${encodeURIComponent(campaignId)}/combat/end-turn`, { method: 'POST' }),

  resolveReaction: (
    campaignId: string,
    payload: { useReaction: boolean; reactionChoice?: string; manualRollValue?: number },
  ) =>
    request<{
      messages: TranscriptMessage[];
      campaign: Campaign;
      rolls: DiceRollRecord[];
      pendingReaction: PendingReaction | null;
    }>(`/api/campaigns/${encodeURIComponent(campaignId)}/combat/reaction`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSettings: () => request<{ settings: MaskedSettings }>('/api/settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    request<{ settings: MaskedSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  exportBackup: () => request<unknown>('/api/backup/export'),
  importBackup: (payload: unknown) =>
    request<{ charactersImported: number; campaignsImported: number; messagesImported: number }>(
      '/api/backup/import',
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  synthesizeVoice: async (
    text: string,
    voiceName?: string,
  ): Promise<
    | { status: 'disabled' }
    | { status: 'ok'; blob: Blob; engine: string }
    | { status: 'error'; error: string }
  > => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14_000);
    try {
      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceName }),
        signal: controller.signal,
      });
      if (res.status === 204) {
        return { status: 'disabled' };
      }
      if (!res.ok) {
        let errorMsg = `HTTP ${res.status}`;
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) errorMsg = data.error;
        } catch {
          // ignore non-JSON error body
        }
        return { status: 'error', error: errorMsg };
      }
      const blob = await res.blob();
      const engine = res.headers.get('X-Voice-Engine') || 'ai-tts';
      return { status: 'ok', blob, engine };
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Timed out after 14s'
          : err instanceof Error
            ? err.message
            : 'Network error';
      return { status: 'error', error: message };
    } finally {
      window.clearTimeout(timer);
    }
  },

  transcribeVoice: (audioBase64: string, mimeType: string) =>
    request<{ transcript: string; engine: string }>('/api/voice/stt', {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
    }),
};
