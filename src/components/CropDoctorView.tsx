import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FlaskConical,
  ImagePlus,
  Leaf,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import { CROPS } from '../data/crops';
import { getCropName, LANG_MAP } from '../data/i18n';
import type { DiseaseDiagnosis, UserProfile } from '../types';
import { prepareImageForAi } from '../utils/image';
import {
  speakInLanguage,
  startVoiceRecognition,
  stopSpeaking,
  type SpeechRecognitionHandle,
} from '../utils/sound';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  sources?: Array<{ title: string; uri: string }>;
}

interface CropDoctorViewProps {
  user: UserProfile | null;
  lang: string;
  initialTab?: 'diagnosis' | 'mitra';
  notify: (msg: string, isError?: boolean) => void;
}

const GUEST_DIAGNOSES_KEY = 'agriconnect_guest_diagnoses';

const STATUS_STYLE: Record<
  DiseaseDiagnosis['health_status'],
  { label: string; bg: string; border: string; text: string; bar: string }
> = {
  HEALTHY: {
    label: 'Healthy Crop',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-900',
    bar: 'bg-emerald-600',
  },
  MILD_STRESS: {
    label: 'Mild Stress / Early Sign',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-900',
    bar: 'bg-amber-500',
  },
  DISEASED: {
    label: 'Disease Detected',
    bg: 'bg-orange-50',
    border: 'border-orange-200',
    text: 'text-orange-950',
    bar: 'bg-orange-500',
  },
  SEVERE_INFECTION: {
    label: 'Severe Infection — Urgent Action',
    bg: 'bg-red-50',
    border: 'border-red-200',
    text: 'text-red-950',
    bar: 'bg-red-600',
  },
  NOT_A_CROP: {
    label: 'Non-Crop Image Detected',
    bg: 'bg-slate-100',
    border: 'border-slate-300',
    text: 'text-slate-800',
    bar: 'bg-slate-400',
  },
};

export function CropDoctorView({ user, lang, initialTab = 'diagnosis', notify }: CropDoctorViewProps) {
  const [subTab, setSubTab] = useState<'diagnosis' | 'mitra'>(initialTab);
  const displayName = user?.name || 'Friend';
  const userRole = user?.role || 'farmer';

  // --- AI Disease Diagnosis State ---
  const [cropSlug, setCropSlug] = useState('');
  const [symptomsNote, setSymptomsNote] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnosis, setDiagnosis] = useState<DiseaseDiagnosis | null>(null);
  const [history, setHistory] = useState<DiseaseDiagnosis[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // --- Kisan Mitra AI Full Chat State ---
  const [chatInput, setChatInput] = useState('');
  const [chatImage, setChatImage] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [continuousVoice, setContinuousVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [recHandle, setRecHandle] = useState<SpeechRecognitionHandle | null>(null);
  const [activeContextDiagnosis, setActiveContextDiagnosis] = useState<DiseaseDiagnosis | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 1,
      role: 'assistant',
      text: `Namaste ${displayName}! I am Kisan Mitra AI with unlimited access. Ask me in ${LANG_MAP[lang]?.nativeName || 'your language'} about crop diseases, organic or chemical treatments, live mandi prices, soil & fertilizer planning, bidding tips, or attach a crop photo directly here.`,
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const continuousRef = useRef(continuousVoice);
  continuousRef.current = continuousVoice;
  const langNative = LANG_MAP[lang]?.nativeName || 'English';

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  // Load saved AI disease diagnosis history (from SQLite when signed in, or localStorage for public visitors)
  useEffect(() => {
    let active = true;
    if (!user) {
      try {
        const raw = window.localStorage.getItem(GUEST_DIAGNOSES_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as DiseaseDiagnosis[];
          if (Array.isArray(parsed)) setHistory(parsed);
        }
      } catch {
        // Ignore storage read error
      }
      return;
    }
    setLoadingHistory(true);
    apiRequest<{ diagnoses: DiseaseDiagnosis[] }>('/ai/diagnoses')
      .then((res) => {
        if (active) setHistory(res.diagnoses || []);
      })
      .catch(() => {
        // Ignore transient error
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Keep initial greeting synced when user switches language before first turn
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 1 && prev[0].role === 'assistant') {
        return [
          {
            id: 1,
            role: 'assistant',
            text: `Namaste ${displayName}! I am Kisan Mitra AI with unlimited access. Ask me in ${langNative} about crop diseases, organic or chemical treatments, live mandi prices, soil & fertilizer planning, bidding tips, or attach a crop photo directly here.`,
          },
        ];
      }
      return prev;
    });
  }, [langNative, displayName]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatBusy, subTab]);

  async function processDiagnosisFile(file: File) {
    try {
      const prepared = await prepareImageForAi(file, 1280, 0.84);
      setImageDataUrl(prepared);
      setDiagnosis(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load image.', true);
    }
  }

  function handleDiagnosisFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void processDiagnosisFile(file);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processDiagnosisFile(file);
  }

  async function handleRunDiagnosis(e: FormEvent) {
    e.preventDefault();
    if (!imageDataUrl) {
      notify('Please upload or capture a crop/leaf photo first.', true);
      return;
    }
    setDiagnosing(true);
    try {
      const res = await apiRequest<{ diagnosis: DiseaseDiagnosis }>('/ai/disease-diagnosis', {
        method: 'POST',
        body: {
          image_base64: imageDataUrl,
          crop_slug: cropSlug,
          symptoms_note: symptomsNote,
          lang,
        },
      });
      setDiagnosis(res.diagnosis);
      setHistory((prev) => {
        const next = [res.diagnosis, ...prev.filter((d) => d.id !== res.diagnosis.id)];
        if (!user) {
          try {
            window.localStorage.setItem(GUEST_DIAGNOSES_KEY, JSON.stringify(next));
          } catch {
            // If image thumbnails exceed browser storage quota, keep text records safely
            try {
              window.localStorage.setItem(
                GUEST_DIAGNOSES_KEY,
                JSON.stringify(next.map((item, idx) => (idx < 8 ? item : { ...item, image_preview: '' })))
              );
            } catch {
              // Ignore storage errors
            }
          }
        }
        return next;
      });
      notify(
        res.diagnosis.health_status === 'HEALTHY'
          ? `AI Diagnosis: ${res.diagnosis.detected_crop} looks healthy!`
          : `AI Diagnosis complete: ${res.diagnosis.disease_name}`
      );
      if (autoSpeak && res.diagnosis.summary) {
        speakInLanguage(`${res.diagnosis.disease_name}. ${res.diagnosis.summary}`, lang);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI Disease Diagnosis failed.', true);
    } finally {
      setDiagnosing(false);
    }
  }

  async function handleDeleteHistory(id?: number) {
    if (!id) return;
    try {
      if (user) {
        await apiRequest(`/ai/diagnoses/${id}`, { method: 'DELETE' });
      }
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (!user) {
          try {
            window.localStorage.setItem(GUEST_DIAGNOSES_KEY, JSON.stringify(next));
          } catch {
            // Ignore
          }
        }
        return next;
      });
      if (diagnosis?.id === id) setDiagnosis(null);
      notify('Removed diagnosis from history.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete entry.', true);
    }
  }

  function openFollowUpInMitra(diag: DiseaseDiagnosis) {
    setActiveContextDiagnosis(diag);
    setSubTab('mitra');
    setChatInput(
      `Based on my ${diag.detected_crop} diagnosis (${diag.disease_name}, ${diag.severity_percent}% severity), what step-by-step spray schedule and dosage precautions should I follow this week?`
    );
  }

  async function handleChatImageSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const prepared = await prepareImageForAi(file, 1024, 0.82);
      setChatImage(prepared);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not attach image.', true);
    }
  }

  async function sendMitraMessage(promptText: string, overrideImage?: string) {
    const trimmed = promptText.trim();
    const attachedImg = overrideImage ?? chatImage;
    if ((!trimmed && !attachedImg) || chatBusy) return;

    const userMsg: ChatMessage = {
      id: Date.now(),
      role: 'user',
      text: trimmed || 'Please diagnose this uploaded crop photo and suggest treatment.',
      imagePreview: attachedImg || undefined,
    };

    const historyPayload = messages
      .filter((m) => m.id !== 1)
      .slice(-40)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setChatImage('');
    setChatBusy(true);

    try {
      const res = await apiRequest<{ reply: string; sources?: Array<{ title: string; uri: string }> }>('/ai/agent', {
        method: 'POST',
        body: {
          text: userMsg.text,
          lang,
          history: historyPayload,
          image_base64: attachedImg || undefined,
          district_id: user?.district_id,
          diagnosis_context: activeContextDiagnosis
            ? {
                detected_crop: activeContextDiagnosis.detected_crop,
                disease_name: activeContextDiagnosis.disease_name,
                scientific_name: activeContextDiagnosis.scientific_name,
                pathogen_type: activeContextDiagnosis.pathogen_type,
                severity_percent: activeContextDiagnosis.severity_percent,
                symptoms_observed: activeContextDiagnosis.symptoms_observed,
                organic_treatment: activeContextDiagnosis.organic_treatment,
                chemical_treatment: activeContextDiagnosis.chemical_treatment,
              }
            : undefined,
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
      const msg = err instanceof Error ? err.message : 'Unable to reach Kisan Mitra AI right now.';
      setMessages((prev) => [...prev, { id: Date.now() + 1, role: 'assistant', text: msg }]);
      notify(msg, true);
    } finally {
      setChatBusy(false);
    }
  }

  function handleChatSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMitraMessage(chatInput);
  }

  function startListeningOnce() {
    stopSpeaking();
    setListening(true);
    const handle = startVoiceRecognition(
      lang,
      (transcript) => {
        setChatInput(transcript);
        void sendMitraMessage(transcript);
      },
      (errMsg) => {
        setContinuousVoice(false);
        notify(errMsg, true);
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
    if (!listening && !chatBusy) {
      startListeningOnce();
    }
  }

  function resetChat() {
    setActiveContextDiagnosis(null);
    setChatImage('');
    stopSpeaking();
    setMessages([
      {
        id: 1,
        role: 'assistant',
        text: `Namaste ${displayName}! I am Kisan Mitra AI with unlimited access. Ask me in ${langNative} about crop diseases, organic or chemical treatments, live mandi prices, soil & fertilizer planning, bidding tips, or attach a crop photo directly here.`,
      },
    ]);
  }

  const quickPrompts = activeContextDiagnosis
    ? [
        `Organic remedy for ${activeContextDiagnosis.disease_name}`,
        `Safe spray timing before harvest for ${activeContextDiagnosis.detected_crop}`,
        `How to stop ${activeContextDiagnosis.disease_name} spreading to nearby plants?`,
      ]
    : userRole === 'farmer'
      ? [
          'What is the best mandi rate for my crops today?',
          'How do I prevent fungal blight after heavy rain?',
          'Which bids on my listings give the best net profit?',
          'Organic neem oil spray ratio per acre',
        ]
      : [
          'Which crops are in peak harvest season right now?',
          'How do I verify produce quality using AgriShield QR Passport?',
          'How does AgriShield escrow protect my bid payment?',
          'Compare today’s modal rates for tomato, onion, and potato',
        ];

  const statusMeta = diagnosis ? STATUS_STYLE[diagnosis.health_status] : null;

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            AI Crop Doctor &amp; Kisan Mitra Voice Assistant <span className="text-xs font-semibold text-emerald-700">· Unlimited Access</span>
          </h2>
          <p className="text-xs text-slate-500">
            Unlimited crop disease photo scans and unlimited continuous voice conversations in {langNative} — no daily limits.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('diagnosis')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition ${
              subTab === 'diagnosis'
                ? 'bg-[#14532D] text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Stethoscope className="h-4 w-4" />
            AI Disease Diagnosis
          </button>
          <button
            type="button"
            onClick={() => setSubTab('mitra')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition ${
              subTab === 'mitra'
                ? 'bg-[#14532D] text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Kisan Mitra AI Chat
          </button>
        </div>
      </div>

      {/* TAB 1: AI DISEASE DIAGNOSIS FOR UPLOADED IMAGES */}
      {subTab === 'diagnosis' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Upload & Controls Column */}
          <form
            onSubmit={handleRunDiagnosis}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Leaf className="h-4 w-4 text-[#14532D]" />
                <h3 className="text-sm font-bold text-slate-900">Upload Crop / Leaf Photo</h3>
              </div>
              <span className="text-[11px] font-semibold text-emerald-700">Output: {langNative}</span>
            </div>

            {/* Drag-and-drop / File / Camera Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`relative overflow-hidden rounded-xl border-2 border-dashed transition ${
                isDragging
                  ? 'border-[#14532D] bg-emerald-50/70'
                  : 'border-slate-300 bg-[#F8FAF8]'
              }`}
            >
              {imageDataUrl ? (
                <div className="relative">
                  <img
                    src={imageDataUrl}
                    alt="Uploaded crop for AI disease diagnosis"
                    className="h-64 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImageDataUrl('');
                      setDiagnosis(null);
                    }}
                    aria-label="Remove uploaded image"
                    className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/75 text-white hover:bg-slate-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
                  <Upload className="h-8 w-8 text-[#14532D]" />
                  <p className="mt-2.5 text-sm font-semibold text-slate-900">
                    Drop a leaf, stem, or harvest photo here
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Clear daylight close-ups of spots, discoloration, pests, or wilting give the highest accuracy.
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                <ImagePlus className="h-4 w-4 text-[#14532D]" />
                Choose Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleDiagnosisFileChange}
                  className="sr-only"
                />
              </label>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                <Camera className="h-4 w-4 text-amber-600" />
                Capture Camera
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleDiagnosisFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <div>
              <label htmlFor="diag-crop" className="block text-xs font-semibold text-slate-700">
                Crop Name (Optional — AI auto-detects if left blank)
              </label>
              <select
                id="diag-crop"
                value={cropSlug}
                onChange={(e) => setCropSlug(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Auto-detect crop from uploaded image</option>
                {CROPS.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {getCropName(c.slug, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="diag-notes" className="block text-xs font-semibold text-slate-700">
                Field Symptoms or Recent Weather Notes (Optional)
              </label>
              <textarea
                id="diag-notes"
                rows={2}
                value={symptomsNote}
                onChange={(e) => setSymptomsNote(e.target.value)}
                placeholder="e.g., Brown rings on lower leaves started 3 days after rain, spreading quickly…"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={diagnosing || !imageDataUrl}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#14532D] px-5 text-sm font-semibold text-white transition hover:bg-[#0F3F22] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {diagnosing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Leaf &amp; Crop Pathology…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Diagnose Disease with AI
                </>
              )}
            </button>

            {/* Saved Recent Scans History */}
            <div className="border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Recent AI Diagnoses ({history.length})
                </h4>
                {loadingHistory && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
              </div>
              {history.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Your past crop disease diagnoses will be saved here for quick reference.
                </p>
              ) : (
                <div className="mt-2.5 max-h-60 space-y-2 overflow-y-auto pr-1">
                  {history.map((item) => (
                    <div
                      key={item.id ?? item.created_at}
                      className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 transition ${
                        diagnosis?.id === item.id
                          ? 'border-[#14532D] bg-emerald-50/50'
                          : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDiagnosis(item);
                          if (item.image_preview) setImageDataUrl(item.image_preview);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        {item.image_preview ? (
                          <img
                            src={item.image_preview}
                            alt={item.detected_crop}
                            className="h-10 w-10 shrink-0 rounded-md border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-[#14532D]">
                            <Leaf className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">{item.disease_name}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {item.detected_crop} · Severity {item.severity_percent}%
                          </p>
                        </div>
                      </button>
                      {item.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteHistory(item.id)}
                          aria-label="Delete diagnosis"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>

          {/* Right Diagnostic Report Column */}
          <div className="lg:col-span-7">
            {!diagnosis ? (
              <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#14532D]">
                  <Stethoscope className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  AI Plant Pathology &amp; Disease Report
                </h3>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
                  Upload or snap a clear close-up photo of an affected leaf, stem, root, or harvest fruit on the left.
                  AgriShield AI will identify the crop, diagnose fungal, bacterial, viral, pest, or nutrient conditions,
                  estimate severity, and provide organic &amp; chemical treatment plans in {langNative}.
                </p>
                <div className="mt-6 grid w-full max-w-lg gap-3 text-left sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-[#F8FAF8] p-3">
                    <p className="text-xs font-bold text-slate-900">1. Visual Symptoms</p>
                    <p className="mt-1 text-[11px] text-slate-500">Pinpoints spots, blight, curling, mildew, or pests directly in your photo.</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-[#F8FAF8] p-3">
                    <p className="text-xs font-bold text-slate-900">2. Organic &amp; Chemical</p>
                    <p className="mt-1 text-[11px] text-slate-500">Provides bio-control options plus standard active ingredients &amp; PHI wait times.</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-[#F8FAF8] p-3">
                    <p className="text-xs font-bold text-slate-900">3. Voice &amp; Follow-up</p>
                    <p className="mt-1 text-[11px] text-slate-500">Listen in {langNative} or ask Kisan Mitra AI for dosage and spray schedules.</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
                {/* Report Status Header */}
                <div className={`rounded-xl border p-4 ${statusMeta?.bg} ${statusMeta?.border}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {diagnosis.health_status === 'HEALTHY' ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                        ) : (
                          <AlertTriangle className="h-5 w-5 text-orange-700" />
                        )}
                        <span className={`text-xs font-bold uppercase tracking-wide ${statusMeta?.text}`}>
                          {statusMeta?.label}
                        </span>
                        <span className="text-xs text-slate-600">· {diagnosis.pathogen_type}</span>
                      </div>
                      <h3 className="mt-1.5 text-xl font-extrabold text-slate-950">
                        {diagnosis.disease_name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-700">
                        Crop: <strong>{diagnosis.detected_crop}</strong>
                        {diagnosis.scientific_name ? ` · Scientific: ${diagnosis.scientific_name}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          speakInLanguage(
                            `${diagnosis.disease_name}. ${diagnosis.summary} ${diagnosis.immediate_actions.join('. ')}`,
                            lang
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-[#14532D]" />
                        Listen ({langNative})
                      </button>
                      <button
                        type="button"
                        onClick={() => openFollowUpInMitra(diagnosis)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3 text-xs font-semibold text-white hover:bg-[#0F3F22]"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-amber-300" />
                        Ask Kisan Mitra AI
                      </button>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg bg-white/85 p-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Severity Index</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {diagnosis.severity_percent}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full transition-all ${statusMeta?.bar}`}
                          style={{ width: `${Math.min(100, Math.max(4, diagnosis.severity_percent))}%` }}
                        />
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/85 p-3">
                      <p className="text-xs font-semibold text-slate-600">AI Confidence</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {Math.round(diagnosis.confidence * 100)}%
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/85 p-3">
                      <p className="text-xs font-semibold text-slate-600">Harvest Grade Impact</p>
                      <p className="mt-1 text-lg font-bold text-[#14532D]">
                        Grade {diagnosis.harvest_grade_impact}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Plain Summary */}
                <div className="rounded-lg border border-slate-200 bg-[#F8FAF8] p-4">
                  <p className="text-sm leading-relaxed text-slate-800">{diagnosis.summary}</p>
                  {diagnosis.affected_parts.length > 0 && (
                    <p className="mt-2 text-xs text-slate-600">
                      <strong className="text-slate-900">Affected Plant Parts:</strong>{' '}
                      {diagnosis.affected_parts.join(', ')}
                    </p>
                  )}
                </div>

                {/* 2x2 Clinical Action Plan */}
                {diagnosis.is_plant_or_crop && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                        <ShieldAlert className="h-4 w-4 text-orange-600" />
                        Symptoms Observed in Photo
                      </h4>
                      <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                        {diagnosis.symptoms_observed.length ? (
                          diagnosis.symptoms_observed.map((s, i) => <li key={i}>{s}</li>)
                        ) : (
                          <li>No visible disease lesions detected in the uploaded image.</li>
                        )}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        Immediate Actions Today
                      </h4>
                      <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                        {diagnosis.immediate_actions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#14532D]">
                        <Leaf className="h-4 w-4 text-[#14532D]" />
                        Organic &amp; Bio-Control Remedies
                      </h4>
                      <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                        {diagnosis.organic_treatment.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                        <FlaskConical className="h-4 w-4 text-sky-700" />
                        Chemical Control &amp; Safety (PHI)
                      </h4>
                      <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                        {diagnosis.chemical_treatment.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {diagnosis.prevention_tips.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                      <ShieldCheck className="h-4 w-4 text-[#14532D]" />
                      Prevention &amp; Future Crop Protection
                    </h4>
                    <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-slate-700 sm:grid-cols-2">
                      {diagnosis.prevention_tips.map((p, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#14532D]" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[11px] leading-relaxed text-slate-500">{diagnosis.disclaimer}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FULL-SCREEN KISAN MITRA AI CONVERSATIONAL ADVISOR */}
      {subTab === 'mitra' && (
        <div className="flex h-[640px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* Chat Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#14532D] px-5 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-amber-300" />
              <div>
                <h3 className="text-sm font-bold">Kisan Mitra AI — Unlimited Voice &amp; Market Advisor</h3>
                <p className="text-[11px] text-emerald-200">
                  Unlimited voice &amp; chat in {langNative} · Hands-free continuous conversation, mandi data &amp; photo diagnosis
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleContinuousVoice}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  continuousVoice
                    ? 'bg-amber-400 text-[#14532D]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                {continuousVoice ? 'Hands-Free Live' : 'Hands-Free Voice'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) stopSpeaking();
                  setAutoSpeak((v) => !v);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
              >
                {autoSpeak ? <Volume2 className="h-3.5 w-3.5 text-amber-300" /> : <VolumeX className="h-3.5 w-3.5" />}
                {autoSpeak ? 'Voice On' : 'Voice Muted'}
              </button>
              <button
                type="button"
                onClick={resetChat}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                New Chat
              </button>
            </div>
          </div>

          {/* Active Disease Diagnosis Context Banner */}
          {activeContextDiagnosis && (
            <div className="flex items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-950">
              <div className="flex items-center gap-2 truncate">
                <Stethoscope className="h-4 w-4 shrink-0 text-[#14532D]" />
                <span className="truncate">
                  Discussing Diagnosis: <strong>{activeContextDiagnosis.disease_name}</strong> on{' '}
                  <strong>{activeContextDiagnosis.detected_crop}</strong> ({activeContextDiagnosis.severity_percent}% severity)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveContextDiagnosis(null)}
                className="shrink-0 text-xs font-semibold text-emerald-800 hover:underline"
              >
                Clear
              </button>
            </div>
          )}

          {/* Message Feed */}
          <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#F8FAF8] p-5">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#14532D] text-white'
                      : 'border border-slate-200 bg-white text-slate-800 shadow-2xs'
                  }`}
                >
                  {m.imagePreview && (
                    <img
                      src={m.imagePreview}
                      alt="Attached crop photo"
                      className="mb-2.5 max-h-48 rounded-lg border border-white/20 object-cover"
                    />
                  )}
                  <p className="whitespace-pre-line">{m.text}</p>
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-2.5 border-t border-slate-100 pt-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Live Sources</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {m.sources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="max-w-full truncate rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-[#14532D] hover:underline"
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
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#14532D] hover:underline"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Listen in {langNative}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {chatBusy && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#14532D]" />
                Kisan Mitra AI is analyzing your question…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Composer & Quick Prompts */}
          <div className="border-t border-slate-200 bg-white p-4">
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={chatBusy}
                  onClick={() => void sendMitraMessage(q)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            {chatImage && (
              <div className="mb-2.5 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2">
                <img src={chatImage} alt="Crop attachment preview" className="h-12 w-12 rounded-md object-cover" />
                <p className="flex-1 text-xs font-medium text-emerald-950">
                  Crop photo attached — Kisan Mitra AI will inspect this image for disease &amp; treatment.
                </p>
                <button
                  type="button"
                  onClick={() => setChatImage('')}
                  aria-label="Remove attached photo"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMic}
                aria-label="Speak using microphone"
                title="Voice input"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition ${
                  listening
                    ? 'border-red-300 bg-red-50 text-red-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>

              <label
                title="Attach leaf or crop photo for AI diagnosis"
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100"
              >
                <Camera className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleChatImageSelect}
                  className="sr-only"
                />
              </label>

              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  listening
                    ? `Listening in ${langNative}… speak now`
                    : `Ask Kisan Mitra AI in ${langNative} or attach a crop photo…`
                }
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-3.5 text-sm focus:border-[#14532D] focus:outline-none"
              />

              <button
                type="submit"
                disabled={chatBusy || (!chatInput.trim() && !chatImage)}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white transition hover:bg-[#0F3F22] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
