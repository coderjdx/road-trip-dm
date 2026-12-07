import type { AppSettings } from '@road-trip-dm/shared';

export const GEMINI_DM_VOICES = [
  { name: 'Charon', label: 'Charon (Warm, deep storyteller)' },
  { name: 'Fenrir', label: 'Fenrir (Bold, dramatic narrator)' },
  { name: 'Kore', label: 'Kore (Clear, expressive guide)' },
  { name: 'Puck', label: 'Puck (Lively, adventurous)' },
  { name: 'Aoede', label: 'Aoede (Melodic, theatrical)' },
  { name: 'Zephyr', label: 'Zephyr (Calm, steady)' },
] as const;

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
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(geminiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text:
                  'Read the following Dungeons & Dragons Dungeon Master narration aloud with natural warmth, dramatic storytelling pacing, and clear conversational enunciation. Speak only the narration:\n\n' +
                  trimmed,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini TTS failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as any;
    const part = json?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data);
    if (!part?.inlineData?.data) {
      throw new Error('Gemini TTS returned no audio data.');
    }

    const pcmBytes = Buffer.from(String(part.inlineData.data), 'base64');
    const sampleRate = parseSampleRateFromMime(part.inlineData.mimeType);
    const wavBuffer = pcmToWav(pcmBytes, sampleRate, 1, 16);
    return {
      buffer: wavBuffer,
      contentType: 'audio/wav',
      engine: `gemini-tts:${voiceName}`,
    };
  }

  const openaiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY;
  if (settings.provider === 'openai' && openaiKey) {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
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
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI TTS failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const arrayBuf = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      contentType: 'audio/mpeg',
      engine: 'openai-tts:onyx',
    };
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
    const model = settings.geminiModel || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

    const res = await fetch(url, {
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
        generationConfig: {
          temperature: 0,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini STT failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as any;
    const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim();
    const cleaned = /^(\[?(silence|no speech|inaudible)\]?)$/i.test(text) ? '' : text;
    return { transcript: cleaned, engine: 'gemini-stt' };
  }

  const openaiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY;
  if (openaiKey) {
    const buf = Buffer.from(audioBase64, 'base64');
    const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    const form = new FormData();
    form.append('model', 'whisper-1');
    form.append('file', new Blob([buf], { type: mimeType || 'audio/webm' }), `speech.${ext}`);

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${openaiKey}` },
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI Whisper failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as { text?: string };
    return { transcript: String(json.text ?? '').trim(), engine: 'openai-whisper' };
  }

  throw new Error('No Gemini or OpenAI API key configured for server audio transcription.');
}
