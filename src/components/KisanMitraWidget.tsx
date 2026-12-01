import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Stethoscope,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import { LANG_MAP, translate } from '../data/i18n';
import { prepareImageForAi } from '../utils/image';
import { speakInLanguage, startVoiceRecognition, stopSpeaking, type SpeechRecognitionHandle } from '../utils/sound';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  sources?: Array<{ title: string; uri: string }>;
}

interface KisanMitraWidgetProps {
  lang: string;
  userName?: string;
  userRole?: string;
  onOpenDoctor?: () => void;
}

export function KisanMitraWidget({
  lang,
  userName = 'Friend',
  userRole = 'guest',
  onOpenDoctor,
}: KisanMitraWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState('');
  const [busy, setBusy] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [continuousVoice, setContinuousVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [recHandle, setRecHandle] = useState<SpeechRecognitionHandle | null>(null);
  const continuousRef = useRef(continuousVoice);
  continuousRef.current = continuousVoice;
  const langNative = LANG_MAP[lang]?.nativeName || 'English';

  const makeWelcome = () => ({
    id: 1,
    role: 'assistant' as const,
    text: `Namaste ${userName}! Unlimited Voice & AI Crop Assistant active in ${langNative}. Speak freely, ask about crop diseases, mandi prices, or attach any crop photo for instant diagnosis.`,
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [makeWelcome()]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 1 && prev[0].role === 'assistant') {
        return [makeWelcome()];
      }
      return prev;
    });
  }, [langNative, userName]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, busy, open]);

  async function handleAttachPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const prepared = await prepareImageForAi(file, 1024, 0.82);
      setAttachedImage(prepared);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load selected image.';
      setMessages((prev) => [...prev, { id: Date.now(), role: 'assistant', text: msg }]);
    }
  }

  async function sendText(promptText: string, overrideImg?: string) {
    const trimmed = promptText.trim();
    const imgToSend = overrideImg ?? attachedImage;
    if ((!trimmed && !imgToSend) || busy) return;

    const userMsg: ChatMessage = {
      id: Date.now(),
      role: 'user',
      text: trimmed || 'Please diagnose this crop photo and suggest treatment.',
      imagePreview: imgToSend || undefined,
    };

    const historyPayload = messages
      .filter((m) => m.id !== 1)
      .slice(-40)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setAttachedImage('');
    setBusy(true);

    try {
      const res = await apiRequest<{ reply: string; sources?: Array<{ title: string; uri: string }> }>('/ai/agent', {
        method: 'POST',
        body: {
          text: userMsg.text,
          lang,
          history: historyPayload,
          image_base64: imgToSend || undefined,
        },
      });
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'assistant', text: res.reply, sources: res.sources },
      ]);
      if (autoSpeak) {
        speakInLanguage(res.reply, lang, () => {
          if (continuousRef.current) {
            startListeningOnce();
          }
        });
      } else if (continuousRef.current) {
        startListeningOnce();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Kisan Mitra right now.';
      setMessages((prev) => [...prev, { id: Date.now() + 1, role: 'assistant', text: msg }]);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void sendText(input);
  }

  function startListeningOnce() {
    stopSpeaking();
    setListening(true);
    const handle = startVoiceRecognition(
      lang,
      (transcript) => {
        setInput(transcript);
        void sendText(transcript);
      },
      (errMsg) => {
        setContinuousVoice(false);
        setMessages((prev) => [...prev, { id: Date.now(), role: 'assistant', text: errMsg }]);
      },
      () => {
        setListening(false);
        setRecHandle(null);
      }
    );
    if (!handle) {
      setListening(false);
      setContinuousVoice(false);
    } else {
      setRecHandle(handle);
    }
  }

  function toggleMic() {
    if (listening && recHandle) {
      setContinuousVoice(false);
      recHandle.stop();
      setListening(false);
      setRecHandle(null);
      return;
    }
    startListeningOnce();
  }

  function toggleContinuousVoice() {
    if (continuousVoice) {
      setContinuousVoice(false);
      recHandle?.stop();
      stopSpeaking();
      setListening(false);
      setRecHandle(null);
      return;
    }
    setContinuousVoice(true);
    setAutoSpeak(true);
    if (!listening && !busy) {
      startListeningOnce();
    }
  }

  const quickChips =
    userRole === 'buyer'
      ? ['Tomato price today', 'Weather & harvest outlook', 'Check crop quality grades']
      : ['Tomato price today', 'Weather forecast for spraying', 'Leaf blight organic remedy', 'Best crops to sow now'];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-5 right-5 z-40 inline-flex min-h-[52px] items-center gap-2.5 rounded-full bg-[#14532D] px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#0F3F22]"
        aria-expanded={open}
      >
        <Mic className="h-4 w-4 text-amber-300" />
        <span className="whitespace-nowrap">{translate(lang, 'askMitra')}</span>
      </button>

      {open && (
        <div className="fixed bottom-20 right-5 z-40 flex h-[540px] w-[min(410px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#14532D] px-4 py-3 text-white">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight">{translate(lang, 'askMitra')}</p>
                <p className="truncate text-[11px] text-emerald-200">
                  {langNative} · Unlimited Voice AI
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleContinuousVoice}
                title={continuousVoice ? 'Stop hands-free continuous listening' : 'Enable hands-free continuous voice conversation'}
                className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition ${
                  continuousVoice
                    ? 'bg-amber-400 text-[#14532D]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                {continuousVoice ? 'Live' : 'Auto'}
              </button>
              {onOpenDoctor && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenDoctor();
                  }}
                  title="Open full AI Crop Doctor & Disease Diagnosis"
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2 text-[11px] font-semibold text-amber-200 hover:bg-white/20"
                >
                  <Stethoscope className="h-3.5 w-3.5" />
                  Doctor
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) stopSpeaking();
                  setAutoSpeak((v) => !v);
                }}
                aria-label={autoSpeak ? 'Mute Kisan Mitra voice' : 'Enable Kisan Mitra voice'}
                title={autoSpeak ? 'Voice playback on' : 'Voice playback muted'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/85 hover:bg-white/15"
              >
                {autoSpeak ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setAttachedImage('');
                  setMessages([makeWelcome()]);
                }}
                aria-label="Reset chat"
                title="New chat"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/85 hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setContinuousVoice(false);
                  recHandle?.stop();
                  stopSpeaking();
                  setOpen(false);
                }}
                aria-label="Close Kisan Mitra"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAF8] p-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#14532D] text-white'
                      : 'border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {m.imagePreview && (
                    <img
                      src={m.imagePreview}
                      alt="Uploaded crop photo"
                      className="mb-2 max-h-36 rounded-lg border border-white/20 object-cover"
                    />
                  )}
                  <p className="whitespace-pre-line">{m.text}</p>
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-2 border-t border-slate-100 pt-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Live Sources</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {m.sources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="max-w-full truncate rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-[#14532D] hover:underline"
                          >
                            {src.title}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => speakInLanguage(m.text, lang)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#14532D] hover:underline"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Listen
                    </button>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14532D]" />
                Kisan Mitra AI is preparing your answer…
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-slate-200 bg-white p-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {quickChips.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendText(q)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            {attachedImage && (
              <div className="mb-2 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-1.5">
                <img src={attachedImage} alt="Attached leaf preview" className="h-9 w-9 rounded object-cover" />
                <span className="flex-1 truncate text-[11px] font-medium text-emerald-950">
                  Photo ready for AI disease diagnosis
                </span>
                <button
                  type="button"
                  onClick={() => setAttachedImage('')}
                  aria-label="Remove attached photo"
                  className="flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={onSubmit} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMic}
                aria-label="Speak using microphone"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition ${
                  listening
                    ? 'border-red-300 bg-red-50 text-red-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <label
                title="Upload crop/leaf photo for AI diagnosis"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100"
              >
                <Camera className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAttachPhoto}
                  className="sr-only"
                />
              </label>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={listening ? 'Listening… speak now' : 'Ask or upload crop photo…'}
                className="min-h-[40px] flex-1 rounded-lg border border-slate-200 px-3 text-sm focus:border-[#14532D] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || (!input.trim() && !attachedImage)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#14532D] text-white transition hover:bg-[#0F3F22] disabled:opacity-50"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
