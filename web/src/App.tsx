import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Car,
  Download,
  HelpCircle,
  Home,
  Settings as SettingsIcon,
  Share,
  Users,
  X,
} from 'lucide-react';
import type {
  Campaign,
  Character55e,
  PendingReaction,
  StarterAdventure,
  TranscriptMessage,
} from '@road-trip-dm/shared';
import { api, type MaskedSettings } from './api';
import { ContinueAdventureView } from './components/ContinueAdventureView';
import { CharactersView } from './components/CharactersView';
import { DriveModeView } from './components/DriveModeView';
import { HelpView } from './components/HelpView';
import { NewAdventureView } from './components/NewAdventureView';
import { SettingsView } from './components/SettingsView';
import { WelcomeView } from './components/WelcomeView';
import { useHandsFreeVoice } from './hooks/useHandsFreeVoice';
import { usePwaInstall } from './hooks/usePwaInstall';

type Screen =
  | 'welcome'
  | 'continue'
  | 'new-adventure'
  | 'characters'
  | 'drive'
  | 'help'
  | 'settings';

export function App() {
  const [screen, setScreen] = useState<Screen>('welcome');
  const [characters, setCharacters] = useState<Character55e[]>([]);
  const [adventures, setAdventures] = useState<StarterAdventure[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [settings, setSettings] = useState<MaskedSettings | null>(null);

  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null);
  const [activeParty, setActiveParty] = useState<Character55e[]>([]);
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [pendingReaction, setPendingReaction] = useState<PendingReaction | null>(null);
  const [unusedEconomyHint, setUnusedEconomyHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('');
  const [showIosInstallGuide, setShowIosInstallGuide] = useState(false);
  const pwa = usePwaInstall();

  const activeCampaignRef = useRef<Campaign | null>(null);
  activeCampaignRef.current = activeCampaign;

  const messagesRef = useRef<TranscriptMessage[]>([]);
  messagesRef.current = messages;

  const loadAll = useCallback(async () => {
    const [charsRes, advRes, campRes, setRes] = await Promise.all([
      api.listCharacters(),
      api.listAdventures(),
      api.listCampaigns(),
      api.getSettings(),
    ]);
    setCharacters(charsRes.characters);
    setAdventures(advRes.adventures);
    setCampaigns(campRes.campaigns);
    setSettings(setRes.settings);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const speakRef = useRef<(text: string) => void>(() => {});

  const handleUtterance = useCallback(
    async (text: string, speakerName?: string, manualRollValue?: number) => {
      const camp = activeCampaignRef.current;
      if (!camp) return;
      setBusy(true);
      try {
        const res = await api.sendTurn(camp.id, {
          speakerName,
          transcript: text,
          manualRollValue,
        });
        setActiveCampaign(res.campaign);
        setPendingReaction(res.pendingReaction);
        setUnusedEconomyHint(res.unusedEconomy?.followUpPrompt ?? null);
        setMessages((prev) => [...prev, ...res.extraMessages, res.message]);
        speakRef.current(res.message.content);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const handleEndTurn = useCallback(async () => {
    const camp = activeCampaignRef.current;
    if (!camp) return;
    setBusy(true);
    try {
      const res = await api.endTurn(camp.id);
      setActiveCampaign(res.campaign);
      setPendingReaction(res.pendingReaction);
      setUnusedEconomyHint(null);
      setMessages((prev) => [...prev, ...res.messages]);
      const dmReplies = res.messages.filter((m) => m.role === 'dm').map((m) => m.content);
      if (dmReplies.length > 0) {
        speakRef.current(dmReplies.join(' '));
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const handleResolveReaction = useCallback(async (useReaction: boolean, choice?: string) => {
    const camp = activeCampaignRef.current;
    if (!camp) return;
    setBusy(true);
    try {
      const res = await api.resolveReaction(camp.id, {
        useReaction,
        reactionChoice: choice,
      });
      setActiveCampaign(res.campaign);
      setPendingReaction(res.pendingReaction);
      setMessages((prev) => [...prev, ...res.messages]);
      const dmReplies = res.messages.filter((m) => m.role === 'dm').map((m) => m.content);
      if (dmReplies.length > 0) {
        speakRef.current(dmReplies.join(' '));
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const handleRecap = useCallback(async () => {
    const camp = activeCampaignRef.current;
    if (!camp) return;
    setBusy(true);
    try {
      const res = await api.resumeCampaign(camp.id);
      setActiveCampaign(res.campaign);
      setActiveParty(res.party);
      setMessages(res.messages);
      setPendingReaction(res.campaign.combat.pendingReaction ?? null);
      speakRef.current(res.recapMessage.content);
    } finally {
      setBusy(false);
    }
  }, []);

  const handleRepeat = useCallback(() => {
    const lastDm = [...messagesRef.current].reverse().find((m) => m.role === 'dm');
    if (lastDm) {
      speakRef.current(lastDm.content);
    }
  }, []);

  const hasGemini = Boolean(settings?.hasGeminiKey || settings?.envGeminiKeyAvailable);
  const hasOpenai = Boolean(settings?.hasOpenaiKey || settings?.envOpenaiKeyAvailable);
  const aiTtsEnabled =
    (settings?.provider === 'gemini' && hasGemini) ||
    (settings?.provider === 'openai' && hasOpenai);
  const aiSttEnabled = hasGemini || hasOpenai;

  const voice = useHandsFreeVoice({
    voiceMode: settings?.voiceMode ?? 'conversational',
    wakeWord: settings?.wakeWord ?? 'hey dm',
    ttsRate: settings?.ttsRate ?? 1.0,
    selectedVoiceUri,
    aiTtsEnabled,
    aiSttEnabled,
    geminiVoice: settings?.geminiVoice ?? 'Charon',
    speechInputMode: settings?.speechInputMode ?? 'auto',
    onUtterance: (text) => handleUtterance(text),
    onEndTurnCommand: handleEndTurn,
    onRecapCommand: handleRecap,
    onRepeatCommand: handleRepeat,
  });

  speakRef.current = voice.speak;

  const handleStartOrResumeCampaign = async (campaignId: string, isResume: boolean) => {
    voice.prepareAudioAndMic();
    setBusy(true);
    try {
      const details = await api.getCampaign(campaignId);
      setActiveCampaign(details.campaign);
      setActiveParty(details.party);
      setPendingReaction(details.campaign.combat.pendingReaction ?? null);
      setUnusedEconomyHint(null);
      setScreen('drive');

      if (isResume) {
        const res = await api.resumeCampaign(campaignId);
        setActiveCampaign(res.campaign);
        setActiveParty(res.party);
        setMessages(res.messages);
        voice.startHandsFree(res.recapMessage.content);
      } else {
        const started = await api.startCampaign(campaignId);
        setActiveCampaign(started.campaign);
        setMessages(started.messages);
        voice.startHandsFree(started.message.content);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleVoiceMode = async () => {
    if (!settings) return;
    const nextMode = settings.voiceMode === 'conversational' ? 'wake_word' : 'conversational';
    const res = await api.updateSettings({ voiceMode: nextMode });
    setSettings(res.settings);
  };

  return (
    <div className="min-h-screen text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-obsidian/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setScreen('welcome')}
            className="flex items-center gap-3 text-left transition hover:opacity-90"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 font-display text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20">
              DM
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold tracking-wide text-white">
                Road Trip <span className="text-lantern">DM</span>
              </h1>
              <p className="text-[11px] text-slate-400">Hands-Free D&amp;D 5.5e Companion</p>
            </div>
          </button>

          <nav className="flex items-center gap-1.5">
            {pwa.canInstall && (
              <button
                type="button"
                onClick={async () => {
                  const outcome = await pwa.triggerInstall();
                  if (outcome === 'ios-guide') {
                    setShowIosInstallGuide(true);
                  }
                }}
                className="mr-1 flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                title="Install Road Trip DM to your Home Screen"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            {activeCampaign && screen !== 'drive' && (
              <button
                type="button"
                onClick={() => setScreen('drive')}
                className="mr-1 flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
              >
                <Car className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Active Drive</span>
              </button>
            )}

            {(
              [
                ['welcome', 'Home', Home],
                ['characters', 'Characters', Users],
                ['help', 'Help', HelpCircle],
                ['settings', 'Settings', SettingsIcon],
              ] as const
            ).map(([id, label, Icon]) => {
              const isSelected =
                screen === id ||
                (id === 'welcome' && (screen === 'continue' || screen === 'new-adventure'));
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setScreen(id)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition ${
                    isSelected
                      ? 'bg-lantern text-slate-950'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {screen === 'welcome' && (
          <WelcomeView
            campaigns={campaigns}
            characters={characters}
            activeCampaign={activeCampaign}
            settings={settings}
            onContinueList={() => setScreen('continue')}
            onResumeDirect={(id) => handleStartOrResumeCampaign(id, true)}
            onReturnToActiveDrive={() => setScreen('drive')}
            onNewAdventure={() => setScreen('new-adventure')}
            onManageCharacters={() => setScreen('characters')}
            onOpenHelp={() => setScreen('help')}
            onOpenSettings={() => setScreen('settings')}
          />
        )}

        {screen === 'continue' && (
          <ContinueAdventureView
            campaigns={campaigns}
            characters={characters}
            onResume={(id) => handleStartOrResumeCampaign(id, true)}
            onCreateNew={() => setScreen('new-adventure')}
            onBack={() => setScreen('welcome')}
            onReload={loadAll}
          />
        )}

        {screen === 'new-adventure' && (
          <NewAdventureView
            adventures={adventures}
            characters={characters}
            settings={settings}
            onLaunched={(id) => handleStartOrResumeCampaign(id, false)}
            onGoToCharacters={() => setScreen('characters')}
            onToggleVoiceMode={handleToggleVoiceMode}
            onBack={() => setScreen('welcome')}
            onReload={loadAll}
          />
        )}

        {screen === 'characters' && (
          <CharactersView
            characters={characters}
            onReload={loadAll}
            onBack={() => setScreen('welcome')}
          />
        )}

        {screen === 'drive' && (
          <DriveModeView
            campaign={activeCampaign}
            party={activeParty}
            messages={messages}
            settings={settings}
            voiceActive={voice.active}
            voicePaused={voice.paused}
            voiceStatus={voice.status}
            interimText={voice.interimText}
            micLevel={voice.micLevel}
            voiceError={voice.voiceError}
            activeTtsEngine={voice.activeTtsEngine}
            activeSttEngine={voice.activeSttEngine}
            speechSupported={voice.speechSupported}
            pendingReaction={pendingReaction}
            unusedEconomyHint={unusedEconomyHint}
            busy={busy}
            onStartHandsFree={() => {
              const lastDm = [...messages].reverse().find((m) => m.role === 'dm');
              voice.startHandsFree(lastDm?.content);
            }}
            onStopHandsFree={voice.stopHandsFree}
            onTogglePause={voice.togglePause}
            onInterruptAndListen={voice.interruptAndListen}
            onFinishSpeakingNow={voice.finishSpeakingNow}
            onToggleVoiceMode={handleToggleVoiceMode}
            onSendUtterance={handleUtterance}
            onEndTurn={handleEndTurn}
            onResolveReaction={handleResolveReaction}
            onRecap={handleRecap}
            onRepeat={handleRepeat}
            onGoToCampaigns={() => setScreen('new-adventure')}
          />
        )}

        {screen === 'help' && <HelpView onBack={() => setScreen('welcome')} />}

        {screen === 'settings' && settings && (
          <SettingsView
            settings={settings}
            voices={voice.voices}
            selectedVoiceUri={selectedVoiceUri}
            onSelectVoiceUri={setSelectedVoiceUri}
            onSaved={setSettings}
          />
        )}
      </main>
      {showIosInstallGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
          onClick={() => setShowIosInstallGuide(false)}
        >
          <div
            className="glass-card w-full max-w-md rounded-3xl border border-amber-500/35 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Add Road Trip DM to Home Screen
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Install it like a native app on iPhone or iPad—with automatic updates whenever a new version deploys.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIosInstallGuide(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm text-slate-200">
              <li className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-300">
                  1
                </span>
                <span>
                  Tap the <Share className="mx-1 inline h-4 w-4 text-sky-400" />{' '}
                  <strong>Share</strong> button in Safari’s toolbar.
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-300">
                  2
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                  <strong>Add</strong>.
                </span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
