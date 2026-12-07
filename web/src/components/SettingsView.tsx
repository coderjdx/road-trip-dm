import React, { useState } from 'react';
import { Download, Key, Mic, Save, Upload, Volume2 } from 'lucide-react';
import { api, type MaskedSettings } from '../api';

const GEMINI_VOICES = [
  ['Charon', 'Charon — Warm, deep storyteller'],
  ['Fenrir', 'Fenrir — Bold, dramatic narrator'],
  ['Kore', 'Kore — Clear, expressive guide'],
  ['Puck', 'Puck — Lively, adventurous'],
  ['Aoede', 'Aoede — Melodic, theatrical'],
  ['Zephyr', 'Zephyr — Calm, steady'],
] as const;

interface SettingsViewProps {
  settings: MaskedSettings;
  voices: SpeechSynthesisVoice[];
  selectedVoiceUri: string;
  onSelectVoiceUri: (uri: string) => void;
  onSaved: (next: MaskedSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  voices,
  selectedVoiceUri,
  onSelectVoiceUri,
  onSaved,
}) => {
  const [provider, setProvider] = useState(settings.provider);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [geminiVoice, setGeminiVoice] = useState(settings.geminiVoice || 'Charon');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState(settings.openaiModel);
  const [voiceMode, setVoiceMode] = useState(settings.voiceMode);
  const [speechInputMode, setSpeechInputMode] = useState<'auto' | 'browser' | 'ai_mic'>(
    settings.speechInputMode || 'auto',
  );
  const [wakeWord, setWakeWord] = useState(settings.wakeWord);
  const [manualRollOverride, setManualRollOverride] = useState(settings.manualRollOverride);
  const [ttsRate, setTtsRate] = useState(settings.ttsRate);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const payload: Record<string, unknown> = {
        provider,
        geminiModel,
        geminiVoice,
        openaiModel,
        voiceMode,
        speechInputMode,
        wakeWord: wakeWord.trim() || 'hey dm',
        manualRollOverride,
        ttsRate,
      };
      if (geminiApiKey.trim()) payload.geminiApiKey = geminiApiKey.trim();
      if (openaiApiKey.trim()) payload.openaiApiKey = openaiApiKey.trim();

      const res = await api.updateSettings(payload);
      onSaved(res.settings);
      setGeminiApiKey('');
      setOpenaiApiKey('');
      setStatusMsg('Settings saved and synced with server.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewVoice = async () => {
    setPreviewing(true);
    setStatusMsg(null);
    try {
      const res = await api.synthesizeVoice(
        'Greetings, travelers. Lantern light flickers across the misty road ahead. Roll for initiative!',
        geminiVoice,
      );
      if (res.status === 'disabled') {
        setStatusMsg('Save a Gemini or OpenAI API key first to preview neural AI voices.');
        return;
      }
      if (res.status === 'error') {
        setStatusMsg(`Voice preview failed: ${res.error}`);
        return;
      }
      const url = URL.createObjectURL(res.blob);
      const audio = new Audio(url);
      audio.playbackRate = ttsRate;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
      setStatusMsg(`Playing ${res.engine} preview!`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewing(false);
    }
  };

  const handleExport = async () => {
    const data = await api.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `road-trip-dm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await api.importBackup(JSON.parse(text));
    setStatusMsg(
      `Imported ${res.charactersImported} characters, ${res.campaignsImported} campaigns, and ${res.messagesImported} messages.`,
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-3xl border border-slate-800 bg-slatecard p-6"
      >
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-white">
            <Key className="h-5 w-5 text-lantern" />
            DM AI Provider (BYOK + Offline Demo)
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Use Offline Demo DM with zero setup, or connect Gemini / OpenAI for full open-ended 5.5e improvisation.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {(
              [
                ['demo', 'Offline Demo DM', 'Zero API key needed'],
                ['gemini', 'Google Gemini', 'Recommended AI DM'],
                ['openai', 'OpenAI GPT', 'BYOK chat completions'],
              ] as const
            ).map(([val, title, sub]) => (
              <button
                key={val}
                type="button"
                onClick={() => setProvider(val)}
                className={`rounded-2xl border p-4 text-left transition ${
                  provider === val
                    ? 'border-lantern bg-amber-500/15 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                <div className="font-bold">{title}</div>
                <div className="mt-1 text-xs opacity-80">{sub}</div>
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>Gemini API Key</span>
                <span className={settings.hasGeminiKey || settings.envGeminiKeyAvailable ? 'text-emerald-400' : 'text-slate-500'}>
                  {settings.hasGeminiKey
                    ? 'Saved on server'
                    : settings.envGeminiKeyAvailable
                      ? 'Env key detected'
                      : 'Not set'}
                </span>
              </div>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIza... (leave blank to keep existing)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <select
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200"
              >
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fastest &amp; recommended)</option>
                <option value="gemini-3.8-flash">gemini-3.8-flash</option>
                <option value="gemini-3.6-flash">gemini-3.6-flash</option>
              </select>
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>OpenAI API Key</span>
                <span className={settings.hasOpenaiKey || settings.envOpenaiKeyAvailable ? 'text-emerald-400' : 'text-slate-500'}>
                  {settings.hasOpenaiKey
                    ? 'Saved on server'
                    : settings.envOpenaiKeyAvailable
                      ? 'Env key detected'
                      : 'Not set'}
                </span>
              </div>
              <input
                type="password"
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="sk-... (leave blank to keep existing)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <select
                value={openaiModel}
                onChange={(e) => setOpenaiModel(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200"
              >
                <option value="gpt-4o-mini">gpt-4o-mini (Fast)</option>
                <option value="gpt-4o">gpt-4o</option>
              </select>
            </div>
          </div>
        </div>

        {/* Voice & Dice Settings */}
        <div className="space-y-4 border-t border-slate-800 pt-5">
          <h3 className="flex items-center gap-2 text-lg font-bold text-white">
            <Mic className="h-5 w-5 text-emerald-400" />
            Hands-Free Voice &amp; Dice Rules
          </h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-slate-300">
              Listening Mode
              <select
                value={voiceMode}
                onChange={(e) => setVoiceMode(e.target.value as 'conversational' | 'wake_word')}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
              >
                <option value="conversational">Conversational (auto-listen after DM + Pause DM)</option>
                <option value="wake_word">Strict Wake-Word (ignore car side chatter)</option>
              </select>
            </label>

            <label className="block text-sm text-slate-300">
              Wake Phrase
              <input
                value={wakeWord}
                onChange={(e) => setWakeWord(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
              />
            </label>

            <label className="block text-sm text-slate-300">
              DM Speech Speed ({ttsRate.toFixed(2)}x)
              <input
                type="range"
                min={0.8}
                max={1.35}
                step={0.05}
                value={ttsRate}
                onChange={(e) => setTtsRate(Number(e.target.value))}
                className="mt-2 w-full accent-amber-400"
              />
            </label>

            <label className="block text-sm text-slate-300">
              Gemini Natural DM Voice
              <div className="mt-1.5 flex gap-2">
                <select
                  value={geminiVoice}
                  onChange={(e) => setGeminiVoice(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                >
                  {GEMINI_VOICES.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={previewing}
                  onClick={handlePreviewVoice}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <Volume2 className="h-4 w-4" />
                  {previewing ? 'Loading...' : 'Preview'}
                </button>
              </div>
            </label>

            <label className="block text-sm text-slate-300">
              Speech Input Engine (Microphone)
              <select
                value={speechInputMode}
                onChange={(e) =>
                  setSpeechInputMode(e.target.value as 'auto' | 'browser' | 'ai_mic')
                }
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
              >
                <option value="auto">Auto (Web Speech + AI Mic fallback)</option>
                <option value="ai_mic">AI Audio Mic (Best for Safari / iOS / Brave / PWA)</option>
                <option value="browser">Browser Web Speech Only</option>
              </select>
            </label>

            <label className="block text-sm text-slate-300">
              Browser Fallback Voice (Demo Mode)
              <select
                value={selectedVoiceUri}
                onChange={(e) => onSelectVoiceUri(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
              >
                <option value="">Auto Best Natural Voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
            <div>
              <div className="text-sm font-bold text-white">Allow Manual Roll Override</div>
              <div className="text-xs text-slate-400">
                App auto-rolls all dice by default. Enable this if passengers want to call out physical d20 rolls.
              </div>
            </div>
            <input
              type="checkbox"
              checked={manualRollOverride}
              onChange={(e) => setManualRollOverride(e.target.checked)}
              className="h-5 w-5 accent-amber-500"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-2xl bg-lantern px-6 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
            >
              <Download className="h-3.5 w-3.5" />
              Export Backup
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500">
              <Upload className="h-3.5 w-3.5" />
              Import Backup
              <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            </label>
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            {statusMsg}
          </div>
        )}
      </form>
    </div>
  );
};
