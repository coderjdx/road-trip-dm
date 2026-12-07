import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceLoopStatus =
  | 'idle'
  | 'speaking'
  | 'listening'
  | 'wake_wait'
  | 'paused'
  | 'thinking';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface UseHandsFreeVoiceOptions {
  voiceMode: 'conversational' | 'wake_word';
  wakeWord: string;
  ttsRate: number;
  selectedVoiceUri?: string;
  onUtterance: (text: string) => Promise<void>;
  onEndTurnCommand: () => Promise<void>;
  onRecapCommand: () => Promise<void>;
  onRepeatCommand: () => void;
}

export function useHandsFreeVoice(options: UseHandsFreeVoiceOptions) {
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<VoiceLoopStatus>('idle');
  const [interimText, setInterimText] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const speakingRef = useRef(false);
  const thinkingRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;

  const speechSupported = Boolean(SpeechRecognitionCtor);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsSupported]);

  const stopRecognition = useCallback(() => {
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const startRecognition = useCallback(() => {
    if (!SpeechRecognitionCtor || !activeRef.current || speakingRef.current || thinkingRef.current) {
      return;
    }

    stopRecognition();

    const rec = new SpeechRecognitionCtor() as SpeechRecognitionLike;
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';
    recognitionRef.current = rec;

    const needsWake = pausedRef.current || optionsRef.current.voiceMode === 'wake_word';
    setStatus(pausedRef.current ? 'paused' : needsWake ? 'wake_wait' : 'listening');

    rec.onresult = async (event) => {
      let interim = '';
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }
      setInterimText(interim || finalTranscript);

      const cleaned = finalTranscript.trim();
      if (!cleaned) return;

      const lower = cleaned.toLowerCase();
      const wake = (optionsRef.current.wakeWord || 'hey dm').toLowerCase().trim();

      if (/\b(pause dm|hold on|table talk|mute dm)\b/.test(lower)) {
        pausedRef.current = true;
        setPaused(true);
        setInterimText('');
        setStatus('paused');
        return;
      }

      const wakeIdx = lower.indexOf(wake);
      const resumeCmd = /\b(resume dm|dm resume|unpause dm)\b/.test(lower);
      if (pausedRef.current || optionsRef.current.voiceMode === 'wake_word') {
        if (wakeIdx === -1 && !resumeCmd) {
          // Ignore side conversation in the car
          setInterimText('');
          return;
        }
        if (pausedRef.current) {
          pausedRef.current = false;
          setPaused(false);
        }
        const stripped = cleaned
          .replace(new RegExp(wake.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '')
          .replace(/\b(resume dm|dm resume|unpause dm)\b/gi, '')
          .trim();
        if (!stripped) {
          setInterimText('');
          speak('I am listening.');
          return;
        }
        await dispatchVoiceCommand(stripped);
        return;
      }

      await dispatchVoiceCommand(cleaned);
    };

    rec.onerror = (ev) => {
      if (!activeRef.current) return;
      if (ev.error === 'aborted') return;
      setTimeout(() => {
        if (activeRef.current && !speakingRef.current && !thinkingRef.current) {
          startRecognition();
        }
      }, 450);
    };

    rec.onend = () => {
      if (activeRef.current && !speakingRef.current && !thinkingRef.current) {
        setTimeout(() => startRecognition(), 220);
      }
    };

    try {
      rec.start();
    } catch {
      // ignore rapid restart
    }
  }, [SpeechRecognitionCtor, stopRecognition]);

  const dispatchVoiceCommand = useCallback(async (text: string) => {
    const lower = text.toLowerCase().trim();
    setInterimText('');
    stopRecognition();

    if (/^(repeat|say that again|what did you say)\b/.test(lower)) {
      optionsRef.current.onRepeatCommand();
      return;
    }

    thinkingRef.current = true;
    setStatus('thinking');
    try {
      if (/^(recap|previously on)\b/.test(lower)) {
        await optionsRef.current.onRecapCommand();
      } else if (
        /\b(end turn|end my turn|that'?s my turn|i'?m done|skip bonus action|pass my turn)\b/.test(
          lower,
        )
      ) {
        await optionsRef.current.onEndTurnCommand();
      } else {
        await optionsRef.current.onUtterance(text);
      }
    } finally {
      thinkingRef.current = false;
      if (activeRef.current && !speakingRef.current) {
        startRecognition();
      } else if (!activeRef.current) {
        setStatus('idle');
      }
    }
  }, [startRecognition, stopRecognition]);

  const speak = useCallback(
    (text: string) => {
      if (!ttsSupported || !text.trim()) {
        if (activeRef.current) startRecognition();
        return;
      }

      stopRecognition();
      window.speechSynthesis.cancel();
      speakingRef.current = true;
      setStatus('speaking');

      // Split into sentence chunks to avoid Chrome's 15-second SpeechSynthesis bug
      const chunks =
        text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g)?.map((c) => c.trim()).filter(Boolean) ?? [
          text,
        ];

      let index = 0;
      const speakNext = () => {
        if (!speakingRef.current) return;
        if (index >= chunks.length) {
          speakingRef.current = false;
          if (activeRef.current) {
            setTimeout(() => startRecognition(), 260);
          } else {
            setStatus('idle');
          }
          return;
        }

        const utter = new SpeechSynthesisUtterance(chunks[index]);
        index += 1;
        utter.rate = Math.max(0.75, Math.min(1.5, optionsRef.current.ttsRate || 1.0));
        if (optionsRef.current.selectedVoiceUri) {
          const v = voices.find((item) => item.voiceURI === optionsRef.current.selectedVoiceUri);
          if (v) utter.voice = v;
        }
        utter.onend = speakNext;
        utter.onerror = () => {
          speakingRef.current = false;
          if (activeRef.current) startRecognition();
          else setStatus('idle');
        };
        window.speechSynthesis.speak(utter);
      };

      speakNext();
    },
    [startRecognition, stopRecognition, ttsSupported, voices],
  );

  const startHandsFree = useCallback(
    (initialPromptToSpeak?: string) => {
      activeRef.current = true;
      pausedRef.current = false;
      setActive(true);
      setPaused(false);
      if (initialPromptToSpeak) {
        speak(initialPromptToSpeak);
      } else {
        startRecognition();
      }
    },
    [speak, startRecognition],
  );

  const stopHandsFree = useCallback(() => {
    activeRef.current = false;
    pausedRef.current = false;
    speakingRef.current = false;
    thinkingRef.current = false;
    setActive(false);
    setPaused(false);
    setInterimText('');
    if (ttsSupported) window.speechSynthesis.cancel();
    stopRecognition();
    setStatus('idle');
  }, [stopRecognition, ttsSupported]);

  const togglePause = useCallback(() => {
    if (!activeRef.current) return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (next && ttsSupported) {
      window.speechSynthesis.cancel();
      speakingRef.current = false;
    }
    startRecognition();
  }, [startRecognition, ttsSupported]);

  const interruptAndListen = useCallback(() => {
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    speakingRef.current = false;
    if (!activeRef.current) {
      activeRef.current = true;
      setActive(true);
    }
    pausedRef.current = false;
    setPaused(false);
    startRecognition();
  }, [startRecognition, ttsSupported]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      speakingRef.current = false;
      if (ttsSupported) window.speechSynthesis.cancel();
      stopRecognition();
    };
  }, [stopRecognition, ttsSupported]);

  return {
    active,
    paused,
    status,
    interimText,
    speechSupported,
    ttsSupported,
    voices,
    speak,
    startHandsFree,
    stopHandsFree,
    togglePause,
    interruptAndListen,
  };
}
