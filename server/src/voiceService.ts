import type { AppSettings } from '@road-trip-dm/shared';
import { normalizeGeminiModel } from './db.js';

export const GEMINI_DM_VOICES = [
  { name: 'Charon', label: 'Charon (Warm, deep storyteller)' },
  { name: 'Fenrir', label: 'Fenrir (Bold, dramatic narrator)' },
  { name: 'Kore', label: 'Kore (Clear, expressive guide)' },
  { name: 'Puck', label: 'Puck (Lively, adventurous)' },
  { name: 'Aoede', label: 'Aoede (Melodic, theatrical)' },
  { name: 'Zephyr', label: 'Zephyr (Calm, steady)' },
] as const;

const GEMINI_TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

const MAX_TTS_CACHE_ENTRIES = 24;
type CachedAudio = { buffer: Buffer; contentType: string; engine: string };
const ttsCache = new Map<string, CachedAudio>();

function getCachedTts(key: string): CachedAudio | undefined {
  const hit = ttsCache.get(key);
  if (!hit) return undefined;
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit;
}

function setCachedTts(key: string, value: CachedAudio): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  }
  ttsCache.set(key, value);
  while (ttsCache.size > MAX_TTS_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey === undefined) break;
    ttsCache.delete(oldestKey);
  }
}

export function formatVoiceApiError(label: string, status: number, errText: string): string {
  if (status === 429) {
    return `${label} quota/rate limit reached (429). Wait a minute or check your Google AI Studio plan & billing.`;
  }
  try {
    const parsed = JSON.parse(errText) as { error?: { message?: unknown } };
    if (parsed?.error?.message) {
      return `${label} failed (${status}): ${String(parsed.error.message).slice(0, 180)}`;
    }
  } catch {
    // ignore non-JSON error bodies
  }
  return `${label} failed (${status}): ${errText.slice(0, 180)}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  label: string,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function pcmToWav(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16,
): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function parseSampleRateFromMime(mimeType: string | undefined): number {
  if (!mimeType) return 24000;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (match?.[1]) {
    const rate = Number(match[1]);
    if (Number.isFinite(rate) && rate >= 8000 && rate <= 96000) {
      return rate;
    }
  }
  return 24000;
}

async function callGeminiTtsModel(
  apiKey: string,
  model: string,
  text: string,
  voiceName: string,
  useLegacySchema: boolean,
): Promise<{ ok: boolean; status: number; errText: string; audio?: { buffer: Buffer; contentType: string } }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = useLegacySchema
    ? {
        contents: [
          {
            parts: [
              {
                text: `Read the following Dungeon Master narration aloud with natural warmth and clear pacing:\n\n${text}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }
    : {
        contents: [
          {
            parts: [
              {
                text,
                speechMetadata: {
                  style: 'Warm, clear, dramatic Dungeons & Dragons Dungeon Master narration.',
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              voice: voiceName,
            },
          },
        },
      };

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    12_000,
    `Gemini TTS (${model})`,
  );

  if (!res.ok) {
    const errText = await res.text();
    return { ok: false, status: res.status, errText };
  }

  const json = (await res.json()) as any;
  const part = json?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data);
  if (!part?.inlineData?.data) {
    return { ok: false, status: 500, errText: 'Gemini TTS returned no audio data.' };
  }

  const rawBytes = Buffer.from(String(part.inlineData.data), 'base64');
  const isAlreadyWav =
    rawBytes.length >= 12 &&
    rawBytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    rawBytes.subarray(8, 12).toString('ascii') === 'WAVE';

  const wavBuffer = isAlreadyWav
    ? rawBytes
    : pcmToWav(rawBytes, parseSampleRateFromMime(part.inlineData.mimeType), 1, 16);

  return {
    ok: true,
    status: 200,
    errText: '',
    audio: {
      buffer: wavBuffer,
      contentType: 'audio/wav',
    },
  };
}

export async function synthesizeSpeech(
  text: string,
  settings: AppSettings,
  overrideVoice?: string,
): Promise<{ buffer: Buffer; contentType: string; engine: string } | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const geminiKey = settings.geminiApiKey || process.env.GEMINI_API_KEY;
  if (settings.provider === 'gemini' && geminiKey) {
    const voiceName = overrideVoice || settings.geminiVoice || 'Charon';
    const cacheKey = `gemini:${voiceName}:${trimmed}`;
    const cached = getCachedTts(cacheKey);
    if (cached) return cached;

    let lastError = 'Gemini TTS failed.';

    for (const model of GEMINI_TTS_MODELS) {
      try {
        let attempt = await callGeminiTtsModel(geminiKey, model, trimmed, voiceName, false);
        if (!attempt.ok && attempt.status === 400) {
          attempt = await callGeminiTtsModel(geminiKey, model, trimmed, voiceName, true);
        }
        if (attempt.ok && attempt.audio) {
          const result: CachedAudio = {
            ...attempt.audio,
            engine: `${model}:${voiceName}`,
          };
          setCachedTts(cacheKey, result);
          return result;
        }
        lastError = formatVoiceApiError(`Gemini TTS (${model})`, attempt.status, attempt.errText);
        if (![404, 429, 500, 502, 503, 504].includes(attempt.status)) {
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : `Gemini TTS (${model}) failed.`;
      }
    }

    throw new Error(lastError);
  }

  const openaiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY;
  if (settings.provider === 'openai' && openaiKey) {
    const cacheKey = `openai:onyx:${trimmed}`;
    const cached = getCachedTts(cacheKey);
    if (cached) return cached;

    const res = await fetchWithTimeout(
      'https://api.openai.com/v1/audio/speech',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini-tts',
          voice: 'onyx',
          input: trimmed,
          response_format: 'mp3',
        }),
      },
      12_000,
      'OpenAI TTS',
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(formatVoiceApiError('OpenAI TTS', res.status, errText));
    }

    const arrayBuf = await res.arrayBuffer();
    const result: CachedAudio = {
      buffer: Buffer.from(arrayBuf),
      contentType: 'audio/mpeg',
      engine: 'openai-tts:onyx',
    };
    setCachedTts(cacheKey, result);
    return result;
  }

  return null;
}

export async function transcribeAudio(
  audioBase64: string,
  mimeType: string,
  settings: AppSettings,
): Promise<{ transcript: string; engine: string }> {
  const geminiKey = settings.geminiApiKey || process.env.GEMINI_API_KEY;
  if (geminiKey && (settings.provider === 'gemini' || !settings.openaiApiKey)) {
    const primaryModel = normalizeGeminiModel(settings.geminiModel);
    const candidateModels = [
      primaryModel,
      ...(['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'] as const).filter(
        (m) => m !== primaryModel,
      ),
    ];

    let lastError: Error | null = null;
    for (const model of candidateModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

      try {
        const res = await fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: 'Transcribe the exact spoken words from this audio clip of players playing Dungeons & Dragons. Output ONLY the plain transcript text with no quotes, timestamps, or commentary. If there is only silence or background noise with no intelligible speech, return an empty string.',
                    },
                    {
                      inlineData: {
                        mimeType: mimeType || 'audio/webm',
                        data: audioBase64,
                      },
                    },
                  ],
                },
              ],
            }),
          },
          10_000,
          `Gemini STT (${model})`,
        );

        if (!res.ok) {
          const errText = await res.text();
          lastError = new Error(`Gemini STT (${model}) failed (${res.status}): ${errText.slice(0, 180)}`);
          if ([404, 429, 500, 502, 503, 504].includes(res.status)) {
            continue;
          }
          throw lastError;
        }

        const json = (await res.json()) as any;
        const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim();
        const cleaned = /^(\[?(silence|no speech|inaudible)\]?)$/i.test(text) ? '' : text;
        return { transcript: cleaned, engine: `gemini-stt:${model}` };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (!/Gemini STT \([^)]+\) failed \(4(?!04|29)\d\d\)/.test(lastError.message)) {
          continue;
        }
        throw lastError;
      }
    }

    throw lastError ?? new Error('Gemini STT failed.');
  }

  const openaiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY;
  if (openaiKey) {
    const buf = Buffer.from(audioBase64, 'base64');
    const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    const form = new FormData();
    form.append('model', 'whisper-1');
    form.append('file', new Blob([buf], { type: mimeType || 'audio/webm' }), `speech.${ext}`);

    const res = await fetchWithTimeout(
      'https://api.openai.com/v1/audio/transcriptions',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: form,
      },
      15_000,
      'OpenAI Whisper',
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI Whisper failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as { text?: string };
    return { transcript: String(json.text ?? '').trim(), engine: 'openai-whisper' };
  }

  throw new Error('No Gemini or OpenAI API key configured for server audio transcription.');
}
