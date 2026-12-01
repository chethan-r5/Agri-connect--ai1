import { LANG_MAP } from '../data/i18n';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Celebratory multi-harmonic chime fanfare played when a bid is won or accepted.
 */
export function playBidWinFanfare(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [
    { freq: 523.25, start: 0, dur: 0.22, gain: 0.16 },      // C5
    { freq: 659.25, start: 0.11, dur: 0.24, gain: 0.17 },   // E5
    { freq: 783.99, start: 0.22, dur: 0.28, gain: 0.18 },   // G5
    { freq: 1046.5, start: 0.34, dur: 0.65, gain: 0.22 },   // C6
    { freq: 1318.5, start: 0.42, dur: 0.60, gain: 0.12 },   // E6 shimmer
    { freq: 1567.98, start: 0.48, dur: 0.55, gain: 0.09 },  // G6 sparkle
  ];

  notes.forEach(({ freq, start, dur, gain }) => {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + start);
    osc2.frequency.setValueAtTime(freq * 2, now + start);

    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.exponentialRampToValueAtTime(gain, now + start + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

    osc.connect(g);
    osc2.connect(g);
    g.connect(ctx.destination);
    osc.start(now + start);
    osc2.start(now + start);
    osc.stop(now + start + dur + 0.04);
    osc2.stop(now + start + dur + 0.04);
  });
}

/**
 * Crisp two-tone ascending chime when a live bid hits the Farmer's dashboard.
 */
export function playNewBidChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [
    { freq: 587.33, start: 0, dur: 0.14 },
    { freq: 880.0, start: 0.1, dur: 0.26 },
  ].forEach(({ freq, start, dur }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + start);
    g.gain.setValueAtTime(0.001, now + start);
    g.gain.exponentialRampToValueAtTime(0.15, now + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.03);
  });
}

/**
 * Stop any ongoing speech synthesis immediately.
 */
export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

/**
 * Speak an announcement in the chosen Indian language via Web Speech Synthesis.
 */
export function speakInLanguage(text: string, langCode: string, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const targetLocale = LANG_MAP[langCode]?.speechLang || 'en-IN';
    utter.lang = targetLocale;
    utter.rate = 0.96;
    utter.pitch = 1.02;

    const voices = window.speechSynthesis.getVoices();
    const exact = voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase());
    const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(langCode.toLowerCase()));
    const indianFallback = voices.find((v) => v.lang.toLowerCase().includes('in'));
    if (exact) utter.voice = exact;
    else if (prefix) utter.voice = prefix;
    else if (indianFallback) utter.voice = indianFallback;

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      onEnd?.();
    };
    utter.onend = done;
    utter.onerror = done;

    window.speechSynthesis.speak(utter);
  } catch {
    // Browser blocked auto-speech prior to user interaction
    onEnd?.();
  }
}

export interface SpeechRecognitionHandle {
  stop: () => void;
}

export function startVoiceRecognition(
  langCode: string,
  onTranscript: (text: string) => void,
  onError: (message: string) => void,
  onEnd?: () => void
): SpeechRecognitionHandle | null {
  if (typeof window === 'undefined') return null;
  const SpeechRec =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance; webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
      .SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

  if (!SpeechRec) {
    onError('Voice microphone is not supported in this browser. Please type your input instead.');
    return null;
  }

  try {
    const rec = new SpeechRec();
    rec.lang = LANG_MAP[langCode]?.speechLang || 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      if (spoken.trim()) onTranscript(spoken.trim());
    };
    rec.onerror = (event) => {
      if (event.error === 'not-allowed') {
        onError('Microphone permission was denied. Please enable microphone access in your browser bar.');
      } else {
        onError(`Microphone capture failed (${event.error}). Please try again.`);
      }
      onEnd?.();
    };
    rec.onend = () => onEnd?.();
    rec.start();
    return { stop: () => rec.stop() };
  } catch {
    onError('Unable to access microphone. Please check browser permissions.');
    return null;
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results?: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
