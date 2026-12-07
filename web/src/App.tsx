import { useCallback, useEffect, useRef, useState } from 'react';
import { Car, Compass, Settings as SettingsIcon, Users } from 'lucide-react';
import type {
  Campaign,
  Character55e,
  PendingReaction,
  StarterAdventure,
  TranscriptMessage,
} from '@road-trip-dm/shared';
import { api, type MaskedSettings } from './api';
import { CampaignsView } from './components/CampaignsView';
import { CharactersView } from './components/CharactersView';
import { DriveModeView } from './components/DriveModeView';
import { SettingsView } from './components/SettingsView';
import { useHandsFreeVoice } from './hooks/useHandsFreeVoice';

type Tab = 'drive' | 'campaigns' | 'characters' | 'settings';

export function App() {
  const [tab, setTab] = useState<Tab>('campaigns');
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

  const voice = useHandsFreeVoice({
    voiceMode: settings?.voiceMode ?? 'conversational',
    wakeWord: settings?.wakeWord ?? 'hey dm',
    ttsRate: settings?.ttsRate ?? 1.0,
    selectedVoiceUri,
    onUtterance: (text) => handleUtterance(text),
    onEndTurnCommand: handleEndTurn,
    onRecapCommand: handleRecap,
    onRepeatCommand: handleRepeat,
  });

  speakRef.current = voice.speak;

  const handleStartOrResumeCampaign = async (campaignId: string, isResume: boolean) => {
    setBusy(true);
    try {
      const details = await api.getCampaign(campaignId);
      setActiveCampaign(details.campaign);
      setActiveParty(details.party);
      setPendingReaction(details.campaign.combat.pendingReaction ?? null);
      setUnusedEconomyHint(null);
      setTab('drive');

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
    <div className="min-h-screen bg-obsidian text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-obsidian/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-lantern text-slate-950 font-black">
              DM
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">Road Trip DM</h1>
              <p className="text-xs text-slate-400">Hands-Free D&amp;D 5.5e Voice Companion</p>
            </div>
          </div>

          <nav className="flex gap-1.5">
            {(
              [
                ['drive', 'Drive Mode', Car],
                ['campaigns', 'Adventures', Compass],
                ['characters', 'Characters', Users],
                ['settings', 'Settings', SettingsIcon],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                  tab === id
                    ? 'bg-lantern text-slate-950'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {tab === 'drive' && (
          <DriveModeView
            campaign={activeCampaign}
            party={activeParty}
            messages={messages}
            settings={settings}
            voiceActive={voice.active}
            voicePaused={voice.paused}
            voiceStatus={voice.status}
            interimText={voice.interimText}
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
            onToggleVoiceMode={handleToggleVoiceMode}
            onSendUtterance={handleUtterance}
            onEndTurn={handleEndTurn}
            onResolveReaction={handleResolveReaction}
            onRecap={handleRecap}
            onRepeat={handleRepeat}
            onGoToCampaigns={() => setTab('campaigns')}
          />
        )}

        {tab === 'campaigns' && (
          <CampaignsView
            campaigns={campaigns}
            adventures={adventures}
            characters={characters}
            onStartCampaign={handleStartOrResumeCampaign}
            onReload={loadAll}
          />
        )}

        {tab === 'characters' && <CharactersView characters={characters} onReload={loadAll} />}

        {tab === 'settings' && settings && (
          <SettingsView
            settings={settings}
            voices={voice.voices}
            selectedVoiceUri={selectedVoiceUri}
            onSelectVoiceUri={setSelectedVoiceUri}
            onSaved={setSettings}
          />
        )}
      </main>
    </div>
  );
}

export default App;
