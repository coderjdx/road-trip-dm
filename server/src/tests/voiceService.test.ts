import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, normalizeGeminiModel } from '../db.js';
import { formatVoiceApiError, pcmToWav, synthesizeSpeech } from '../voiceService.js';

test('normalizeGeminiModel upgrades retired 1.x/2.x and blank models to gemini-3.5-flash-lite', () => {
  assert.equal(normalizeGeminiModel(undefined), 'gemini-3.5-flash-lite');
  assert.equal(normalizeGeminiModel(''), 'gemini-3.5-flash-lite');
  assert.equal(normalizeGeminiModel('gemini-2.5-flash'), 'gemini-3.5-flash-lite');
  assert.equal(normalizeGeminiModel('gemini-2.0-flash-lite'), 'gemini-3.5-flash-lite');
  assert.equal(normalizeGeminiModel('gemini-1.5-pro'), 'gemini-3.5-flash-lite');
  assert.equal(normalizeGeminiModel('gemini-3.8-flash'), 'gemini-3.8-flash');
});

test('pcmToWav prepends a valid 44-byte RIFF/WAVE PCM header', () => {
  const pcm = Buffer.alloc(4800, 0); // 100ms of 24kHz 16-bit mono silence
  const wav = pcmToWav(pcm, 24000, 1, 16);

  assert.equal(wav.length, 44 + pcm.length);
  assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wav.readUInt32LE(4), 36 + pcm.length);
  assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(wav.subarray(12, 16).toString('ascii'), 'fmt ');
  assert.equal(wav.readUInt16LE(20), 1); // PCM
  assert.equal(wav.readUInt16LE(22), 1); // Mono
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.subarray(36, 40).toString('ascii'), 'data');
  assert.equal(wav.readUInt32LE(40), pcm.length);
});

test('synthesizeSpeech returns null when provider is demo', async () => {
  const res = await synthesizeSpeech('Hello travelers!', {
    ...DEFAULT_SETTINGS,
    provider: 'demo',
  });
  assert.equal(res, null);
});

test('formatVoiceApiError formats 429 quota and JSON error messages cleanly without raw braces', () => {
  const quotaMsg = formatVoiceApiError(
    'Gemini TTS (gemini-3.8-flash-lite-tts)',
    429,
    '{"error":{"code":429,"message":"You exceeded your current quota"}}',
  );
  assert.ok(quotaMsg.includes('quota/rate limit reached (429)'));
  assert.equal(quotaMsg.includes('{'), false);

  const jsonMsg = formatVoiceApiError(
    'Gemini TTS (gemini-3.8-flash-tts)',
    503,
    '{"error":{"code":503,"message":"Service temporarily unavailable"}}',
  );
  assert.equal(jsonMsg, 'Gemini TTS (gemini-3.8-flash-tts) failed (503): Service temporarily unavailable');
});
