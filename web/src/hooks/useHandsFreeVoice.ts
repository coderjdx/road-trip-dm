import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';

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
  aiTtsEnabled: boolean;
  aiSttEnabled: boolean;
  geminiVoice?: string;
  speechInputMode: 'auto' | 'browser' | 'ai_mic';
  onUtterance: (text: string) => Promise<void>;
  onEndTurnCommand: () => Promise<void>;
  onRecapCommand: () => Promise<void>;
  onRepeatCommand: () => void;
}

const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

function pickBestBrowserVoice(voices: SpeechSynthesisVoice[], preferredUri?: string): SpeechSynthesisVoice | null {
  if (preferredUri) {
    const exact = voices.find((v) => v.voiceURI === preferredUri);
    if (exact) return exact;
  }
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length > 0 ? english : voices;
  const preferredKeywords = ['natural', 'neural', 'google us english', 'google uk english', 'enhanced', 'premium', 'samantha', 'daniel', 'aria', 'guy'];
  for (const kw of preferredKeywords) {
    const found = pool.find((v) => v.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return pool[0] ?? null;
}

export function useHandsFreeVoice(options: UseHandsFreeVoiceOptions) {
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<VoiceLoopStatus>('idle');
  const [interimText, setInterimText] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [activeTtsEngine, setActiveTtsEngine] = useState<'ai' | 'browser'>('browser');
  const [activeSttEngine, setActiveSttEngine] = useState<'browser' | 'ai_mic'>('browser');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const speakingRef = useRef(false);
  const thinkingRef = useRef(false);
  const forceAiMicRef = useRef(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const speakSeqRef = useRef(0);

  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;

  const speechSupported = Boolean(SpeechRecognitionCtor) || (typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia));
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

  const stopMeter = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopAiMic = useCallback((discard = true) => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    discardRecordingRef.current = discard;
    const mr = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (mr && mr.state !== 'inactive') {
      try {
        mr.stop();
      } catch {
        // ignore
      }
    }
    stopMeter();
  }, [stopMeter]);

  const stopBrowserRecognition = useCallback(() => {
    const oldRec = recognitionRef.current;
    recognitionRef.current = null;
    if (oldRec) {
      // Detach handlers BEFORE aborting so old instance cannot trigger restart loops
      oldRec.onresult = null;
      oldRec.onerror = null;
      oldRec.onend = null;
      try {
        oldRec.abort();
      } catch {
        // ignore
      }
    }
    stopMeter();
  }, [stopMeter]);

  const stopAllListening = useCallback(() => {
    stopBrowserRecognition();
    stopAiMic(true);
  }, [stopAiMic, stopBrowserRecognition]);

  const stopAudioPlayback = useCallback(() => {
    speakSeqRef.current += 1;
    speakingRef.current = false;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
  }, [ttsSupported]);

  const ensureMicStream = useCallback(async (): Promise<MediaStream | null> => {
    if (micStreamRef.current && micStreamRef.current.active) {
      return micStreamRef.current;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone access requires HTTPS or a supported browser.');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;
      setVoiceError(null);
      return stream;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError(
          'Microphone permission was blocked. Click the lock/mic icon in your browser address bar, allow Microphone, and tap Start DM again.',
        );
      } else if (name === 'NotFoundError') {
        setVoiceError('No microphone device found.');
      } else {
        setVoiceError(err instanceof Error ? err.message : 'Unable to access microphone.');
      }
      return null;
    }
  }, []);

  const startLevelMeter = useCallback(
    (stream: MediaStream, onRms?: (rms: number) => void) => {
      stopMeter();
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);

      meterTimerRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const scaled = Math.min(1, rms * 5.5);
        setMicLevel(scaled);
        onRms?.(rms);
      }, 65);
    },
    [stopMeter],
  );

  // Must be called synchronously inside user click/tap when possible to unlock audio + mic
  const prepareAudioAndMic = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    try {
      audioRef.current.src = SILENT_WAV;
      audioRef.current.play().catch(() => {});
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utter = new SpeechSynthesisUtterance('');
        utter.volume = 0;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore
      }
    }
    void ensureMicStream();
  }, [ensureMicStream]);

  const speakRef = useRef<(text: string) => void>(() => {});
  const startListeningRef = useRef<() => void>(() => {});

  const handleRecognizedUtterance = useCallback(async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned) {
      if (activeRef.current && !speakingRef.current && !thinkingRef.current) {
        startListeningRef.current();
      }
      return;
    }

    const lower = cleaned.toLowerCase();
    const wake = (optionsRef.current.wakeWord || 'hey dm').toLowerCase().trim();

    if (/\b(pause dm|hold on|table talk|mute dm)\b/.test(lower)) {
      pausedRef.current = true;
      setPaused(true);
      setInterimText('');
      setStatus('paused');
      if (activeRef.current) startListeningRef.current();
      return;
    }

    const wakeIdx = lower.indexOf(wake);
    const resumeCmd = /\b(resume dm|dm resume|unpause dm)\b/.test(lower);
    if (pausedRef.current || optionsRef.current.voiceMode === 'wake_word') {
      if (wakeIdx === -1 && !resumeCmd) {
        setInterimText('');
        if (activeRef.current) startListeningRef.current();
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
        speakRef.current('I am listening.');
        return;
      }
      await dispatchVoiceCommand(stripped);
      return;
    }

    await dispatchVoiceCommand(cleaned);
  }, []);

  const dispatchVoiceCommand = useCallback(async (text: string) => {
    const lower = text.toLowerCase().trim();
    setInterimText('');
    stopAllListening();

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
        startListeningRef.current();
      } else if (!activeRef.current) {
        setStatus('idle');
      }
    }
  }, [stopAllListening]);

  const startAiMicListening = useCallback(async () => {
    if (!activeRef.current || speakingRef.current || thinkingRef.current) return;
    stopAllListening();

    const stream = await ensureMicStream();
    if (!stream || !activeRef.current || speakingRef.current || thinkingRef.current) {
      if (!stream) {
        activeRef.current = false;
        setActive(false);
        setStatus('idle');
      }
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setVoiceError('MediaRecorder is unavailable in this browser.');
      return;
    }

    setActiveSttEngine('ai_mic');
    const needsWake = pausedRef.current || optionsRef.current.voiceMode === 'wake_word';
    setStatus(pausedRef.current ? 'paused' : needsWake ? 'wake_wait' : 'listening');

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;
    discardRecordingRef.current = false;

    const chunks: BlobPart[] = [];
    const startedAt = Date.now();
    let speechDetected = false;
    let lastLoudAt = Date.now();

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      stopMeter();
      if (discardRecordingRef.current || !activeRef.current) return;

      const recordedBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (!speechDetected || recordedBlob.size < 1200) {
        if (activeRef.current && !speakingRef.current && !thinkingRef.current) {
          startListeningRef.current();
        }
        return;
      }

      thinkingRef.current = true;
      setStatus('thinking');
      setInterimText('Transcribing speech...');
      try {
        const base64 = await blobToBase64(recordedBlob);
        const sttRes = await api.transcribeVoice(base64, recordedBlob.type || 'audio/webm');
        thinkingRef.current = false;
        if (sttRes.transcript) {
          setVoiceError(null);
          await handleRecognizedUtterance(sttRes.transcript);
        } else {
          setInterimText('');
          if (activeRef.current && !speakingRef.current) startListeningRef.current();
        }
      } catch (err) {
        thinkingRef.current = false;
        setInterimText('');
        setVoiceError(err instanceof Error ? err.message : 'Voice transcription failed.');
        if (activeRef.current && !speakingRef.current) {
          window.setTimeout(() => startListeningRef.current(), 900);
        }
      }
    };

    recorder.start(250);

    startLevelMeter(stream, (rms) => {
      const now = Date.now();
      if (rms > 0.018) {
        if (!speechDetected) {
          speechDetected = true;
          setInterimText('Hearing you...');
        }
        lastLoudAt = now;
      }
      const elapsed = now - startedAt;
      const silenceMs = now - lastLoudAt;
      if (
        mediaRecorderRef.current === recorder &&
        recorder.state === 'recording' &&
        ((speechDetected && silenceMs > 1350) ||
          (speechDetected && elapsed > 16000) ||
          (!speechDetected && elapsed > 11000))
      ) {
        discardRecordingRef.current = !speechDetected;
        recorder.stop();
      }
    });
  }, [ensureMicStream, handleRecognizedUtterance, startLevelMeter, stopAllListening, stopMeter]);

  const startBrowserListening = useCallback(async () => {
    if (!SpeechRecognitionCtor || !activeRef.current || speakingRef.current || thinkingRef.current) {
      return;
    }

    stopAllListening();

    // Ensure mic permission & start live level meter so user sees audio input
    const stream = await ensureMicStream();
    if (!stream || !activeRef.current || speakingRef.current || thinkingRef.current) {
      if (!stream) {
        activeRef.current = false;
        setActive(false);
        setStatus('idle');
      }
      return;
    }
    startLevelMeter(stream);

    setActiveSttEngine('browser');
    const rec = new SpeechRecognitionCtor() as SpeechRecognitionLike;
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';
    recognitionRef.current = rec;

    const needsWake = pausedRef.current || optionsRef.current.voiceMode === 'wake_word';
    setStatus(pausedRef.current ? 'paused' : needsWake ? 'wake_wait' : 'listening');

    let handledFinal = false;

    rec.onresult = async (event) => {
      if (recognitionRef.current !== rec) return;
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
      handledFinal = true;
      setVoiceError(null);
      await handleRecognizedUtterance(cleaned);
    };

    rec.onerror = (ev) => {
      if (recognitionRef.current !== rec || !activeRef.current) return;
      if (ev.error === 'aborted') return;

      if (ev.error === 'not-allowed') {
        setVoiceError('Browser microphone permission denied. Allow Microphone access and retry.');
        activeRef.current = false;
        setActive(false);
        stopAllListening();
        setStatus('idle');
        return;
      }

      if (
        (ev.error === 'network' ||
          ev.error === 'service-not-allowed' ||
          ev.error === 'audio-capture' ||
          ev.error === 'language-not-supported') &&
        optionsRef.current.aiSttEnabled &&
        optionsRef.current.speechInputMode === 'auto'
      ) {
        forceAiMicRef.current = true;
        void startAiMicListening();
        return;
      }

      if (ev.error !== 'no-speech') {
        setVoiceError(`Speech recognition error: ${ev.error}`);
      }
    };

    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      recognitionRef.current = null;
      if (!handledFinal && activeRef.current && !speakingRef.current && !thinkingRef.current) {
        window.setTimeout(() => {
          if (activeRef.current && !speakingRef.current && !thinkingRef.current) {
            startListeningRef.current();
          }
        }, 250);
      }
    };

    try {
      rec.start();
    } catch {
      window.setTimeout(() => {
        if (activeRef.current && !speakingRef.current && !thinkingRef.current) {
          startListeningRef.current();
        }
      }, 450);
    }
  }, [
    SpeechRecognitionCtor,
    ensureMicStream,
    handleRecognizedUtterance,
    startAiMicListening,
    startLevelMeter,
    stopAllListening,
  ]);

  const startListening = useCallback(() => {
    if (!activeRef.current || speakingRef.current || thinkingRef.current) return;
    const mode = optionsRef.current.speechInputMode;
    const shouldUseAiMic =
      (mode === 'ai_mic' && optionsRef.current.aiSttEnabled) ||
      (mode === 'auto' &&
        optionsRef.current.aiSttEnabled &&
        (!SpeechRecognitionCtor || forceAiMicRef.current));

    if (shouldUseAiMic) {
      void startAiMicListening();
    } else if (SpeechRecognitionCtor) {
      void startBrowserListening();
    } else {
      setVoiceError(
        'Web Speech Recognition is unavailable in this browser. Add a Gemini/OpenAI key in Settings to enable universal AI Mic listening.',
      );
      activeRef.current = false;
      setActive(false);
      setStatus('idle');
    }
  }, [SpeechRecognitionCtor, startAiMicListening, startBrowserListening]);

  startListeningRef.current = startListening;

  const speakWithBrowser = useCallback(
    (text: string, seq: number) => {
      if (!ttsSupported || !text.trim()) {
        speakingRef.current = false;
        if (activeRef.current) startListening();
        else setStatus('idle');
        return;
      }

      setActiveTtsEngine('browser');
      window.speechSynthesis.cancel();

      const chunks =
        text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g)?.map((c) => c.trim()).filter(Boolean) ?? [
          text,
        ];
      const chosenVoice = pickBestBrowserVoice(voices, optionsRef.current.selectedVoiceUri);

      let index = 0;
      const speakNext = () => {
        if (!speakingRef.current || speakSeqRef.current !== seq) return;
        if (index >= chunks.length) {
          speakingRef.current = false;
          if (activeRef.current) {
            window.setTimeout(() => startListening(), 260);
          } else {
            setStatus('idle');
          }
          return;
        }

        const utter = new SpeechSynthesisUtterance(chunks[index]);
        index += 1;
        utter.rate = Math.max(0.75, Math.min(1.5, optionsRef.current.ttsRate || 1.0));
        if (chosenVoice) utter.voice = chosenVoice;
        utter.onend = speakNext;
        utter.onerror = () => {
          if (speakSeqRef.current !== seq) return;
          speakingRef.current = false;
          if (activeRef.current) startListening();
          else setStatus('idle');
        };
        window.speechSynthesis.speak(utter);
      };

      speakNext();
    },
    [startListening, ttsSupported, voices],
  );

  const speak = useCallback(
    (text: string) => {
      if (!text.trim()) {
        if (activeRef.current) startListening();
        return;
      }

      stopAllListening();
      stopAudioPlayback();

      const seq = speakSeqRef.current + 1;
      speakSeqRef.current = seq;
      speakingRef.current = true;
      setStatus('speaking');

      if (optionsRef.current.aiTtsEnabled) {
        setInterimText('Synthesizing Gemini voice...');
        api
          .synthesizeVoice(text, optionsRef.current.geminiVoice)
          .then(async (res) => {
            if (speakSeqRef.current !== seq || !speakingRef.current) return;
            setInterimText('');
            if (res.status === 'disabled') {
              speakWithBrowser(text, seq);
              return;
            }
            if (res.status === 'error') {
              setVoiceError(`Gemini voice unavailable (${res.error}) — using browser voice.`);
              speakWithBrowser(text, seq);
              return;
            }

            setVoiceError(null);
            setActiveTtsEngine('ai');
            const url = URL.createObjectURL(res.blob);
            audioUrlRef.current = url;

            if (!audioRef.current) {
              audioRef.current = new Audio();
            }
            const audio = audioRef.current;
            audio.src = url;
            audio.playbackRate = Math.max(0.75, Math.min(1.5, optionsRef.current.ttsRate || 1.0));

            audio.onended = () => {
              if (speakSeqRef.current !== seq) return;
              if (audioUrlRef.current === url) {
                URL.revokeObjectURL(url);
                audioUrlRef.current = null;
              }
              speakingRef.current = false;
              if (activeRef.current) {
                window.setTimeout(() => startListening(), 260);
              } else {
                setStatus('idle');
              }
            };

            audio.onerror = () => {
              if (speakSeqRef.current !== seq) return;
              speakWithBrowser(text, seq);
            };

            try {
              await audio.play();
            } catch {
              speakWithBrowser(text, seq);
            }
          })
          .catch((err) => {
            if (speakSeqRef.current !== seq) return;
            setInterimText('');
            const msg = err instanceof Error ? err.message : 'Request failed';
            setVoiceError(`Gemini voice unavailable (${msg}) — using browser voice.`);
            speakWithBrowser(text, seq);
          });
        return;
      }

      speakWithBrowser(text, seq);
    },
    [speakWithBrowser, startListening, stopAllListening, stopAudioPlayback],
  );

  speakRef.current = speak;

  const startHandsFree = useCallback(
    (initialPromptToSpeak?: string) => {
      setVoiceError(null);
      prepareAudioAndMic();
      activeRef.current = true;
      pausedRef.current = false;
      setActive(true);
      setPaused(false);
      if (initialPromptToSpeak) {
        speak(initialPromptToSpeak);
      } else {
        startListening();
      }
    },
    [prepareAudioAndMic, speak, startListening],
  );

  const stopHandsFree = useCallback(() => {
    activeRef.current = false;
    pausedRef.current = false;
    thinkingRef.current = false;
    setActive(false);
    setPaused(false);
    setInterimText('');
    stopAudioPlayback();
    stopAllListening();
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setStatus('idle');
  }, [stopAllListening, stopAudioPlayback]);

  const togglePause = useCallback(() => {
    if (!activeRef.current) return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (next) {
      stopAudioPlayback();
    }
    startListening();
  }, [startListening, stopAudioPlayback]);

  const interruptAndListen = useCallback(() => {
    prepareAudioAndMic();
    stopAudioPlayback();
    if (!activeRef.current) {
      activeRef.current = true;
      setActive(true);
    }
    pausedRef.current = false;
    setPaused(false);
    startListening();
  }, [prepareAudioAndMic, startListening, stopAudioPlayback]);

  const finishSpeakingNow = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state === 'recording') {
      discardRecordingRef.current = false;
      mr.stop();
    }
  }, []);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      stopAudioPlayback();
      stopAllListening();
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopAllListening, stopAudioPlayback]);

  return {
    active,
    paused,
    status,
    interimText,
    micLevel,
    voiceError,
    activeTtsEngine,
    activeSttEngine,
    speechSupported,
    ttsSupported,
    voices,
    prepareAudioAndMic,
    speak,
    startHandsFree,
    stopHandsFree,
    togglePause,
    interruptAndListen,
    finishSpeakingNow,
  };
}
