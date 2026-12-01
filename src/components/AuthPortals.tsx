import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Globe,
  MapPin,
  Mic,
  Search,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Store,
  TrendingUp,
} from 'lucide-react';
import { apiRequest, setMemoryToken } from '../api';
import { BRAND_ASSETS, CROPS } from '../data/crops';
import { DISTRICT_MAP, DISTRICTS, INDIAN_STATES } from '../data/districts';
import { getCropName, LANGUAGES, translate } from '../data/i18n';
import type { UserProfile, UserRole } from '../types';
import { CropPhoto } from './CropPhoto';
import { DistrictSelect } from './DistrictSelect';

interface AuthPortalsProps {
  lang: string;
  setLang: (code: string) => void;
  onAuthenticated: (user: UserProfile) => void;
  onOpenAiDoctor?: (tab?: 'diagnosis' | 'mitra') => void;
}

export function AuthPortals({ lang, setLang, onAuthenticated, onOpenAiDoctor }: AuthPortalsProps) {
  const [portal, setPortal] = useState<'gateway' | 'farmer' | 'buyer'>('gateway');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Auth form fields (strictly empty — zero demo logins!)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [districtId, setDistrictId] = useState('bengaluru-rural');
  const [village, setVillage] = useState('');
  const [buyerType, setBuyerType] = useState('Wholesaler');

  // Directory filters on gateway
  const [cropQuery, setCropQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showAllCrops, setShowAllCrops] = useState(false);

  const filteredCrops = CROPS.filter((c) => {
    const locName = getCropName(c.slug, lang).toLowerCase();
    const q = cropQuery.trim().toLowerCase();
    const matchText =
      !q ||
      c.name.toLowerCase().includes(q) ||
      locName.includes(q) ||
      c.localHint.toLowerCase().includes(q);
    const matchCat = !categoryFilter || c.category === categoryFilter;
    const matchState =
      !stateFilter ||
      DISTRICTS.some((d) => d.state === stateFilter && d.specialties.includes(c.slug)) ||
      c.topDistricts.some((id) => DISTRICT_MAP[id]?.state === stateFilter);
    const matchDist =
      !districtFilter ||
      c.topDistricts.includes(districtFilter) ||
      Boolean(DISTRICT_MAP[districtFilter]?.specialties.includes(c.slug));
    return matchText && matchCat && matchState && matchDist;
  });

  async function handleSubmit(e: FormEvent, role: UserRole) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = authTab === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        authTab === 'login'
          ? { role, phone, password }
          : {
              role,
              name,
              phone,
              password,
              district_id: districtId,
              village,
              buyer_type: buyerType,
              lang,
            };

      const res = await apiRequest<{ token: string; user: UserProfile }>(endpoint, {
        method: 'POST',
        body: payload,
      });
      setMemoryToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  function openPortal(target: 'farmer' | 'buyer', tab: 'login' | 'register' = 'login') {
    setError('');
    setPortal(target);
    setAuthTab(tab);
  }

  if (portal === 'farmer' || portal === 'buyer') {
    const isFarmer = portal === 'farmer';
    return (
      <div className="min-h-screen bg-[#F8FAF8]">
        <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setPortal('gateway')}
              className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              {translate(lang, 'backToGateway')}
            </button>
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-slate-500" />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="my-auto grid items-stretch gap-8 py-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#14532D] p-8 text-white lg:col-span-5">
              <div>
                <div className="flex items-center gap-4">
                  <img
                    src={BRAND_ASSETS.logo}
                    alt="AgriConnect Emblem"
                    className="h-20 w-20 rounded-2xl border border-white/25 bg-white object-contain p-1.5 shadow-md"
                  />
                  <div>
                    <h1 className="text-2xl font-extrabold tracking-tight">{translate(lang, 'brand')}</h1>
                    <p className="mt-0.5 text-sm text-emerald-200">
                      {isFarmer ? translate(lang, 'farmerPortal') : translate(lang, 'buyerPortal')}
                    </p>
                  </div>
                </div>

                <h2 className="mt-8 text-2xl font-bold leading-snug">
                  {translate(lang, 'heroHeadline')}
                </h2>

                <ul className="mt-6 space-y-3 text-sm text-emerald-100">
                  {isFarmer ? (
                    <>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>100% Free Forever for Farmers — zero listing or commission fees.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>Instant live bids spoken aloud in all 23 Indian languages.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>AgriShield QR Quality Passport and escrow-secured payments.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>Earn loyalty points redeemable for seeds, drip kits, and sprayers.</span>
                      </li>
                    </>
                  ) : (
                    <>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>Real-time stock-market-style bidding with Fair Price Meter.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>Interactive nearby farmer map with 5 km to 100 km radius filters.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>Permanent wishlist with live price-change alerts and voice bidding.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>Escrow protection, 24h/72h inspection window, and downloadable receipts.</span>
                      </li>
                    </>
                  )}
                </ul>
              </div>

              <div className="mt-8 border-t border-white/15 pt-5 text-xs text-emerald-200">
                Need the other portal?{' '}
                <button
                  type="button"
                  onClick={() => openPortal(isFarmer ? 'buyer' : 'farmer', authTab)}
                  className="font-semibold text-amber-300 underline underline-offset-2 hover:text-amber-200"
                >
                  Switch to {isFarmer ? 'Buyer Portal' : 'Farmer Portal'}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-8 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {isFarmer ? translate(lang, 'farmerPortal') : translate(lang, 'buyerPortal')}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {translate(lang, 'noDemoNotice')}
                  </p>
                </div>
                <div className="flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setAuthTab('login');
                    }}
                    className={`rounded-md px-4 py-2 text-xs font-semibold transition ${
                      authTab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {translate(lang, 'signIn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setAuthTab('register');
                    }}
                    className={`rounded-md px-4 py-2 text-xs font-semibold transition ${
                      authTab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {translate(lang, 'createAccount')}
                  </button>
                </div>
              </div>

              <form onSubmit={(e) => handleSubmit(e, portal)} className="mt-6 space-y-4">
                {authTab === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700">
                      {translate(lang, 'fullName')}
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={translate(lang, 'fullName')}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-phone" className="block text-sm font-medium text-slate-700">
                    {translate(lang, 'mobileNumber')}
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit mobile number"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="auth-pass" className="block text-sm font-medium text-slate-700">
                    {translate(lang, 'password')}
                  </label>
                  <input
                    id="auth-pass"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={translate(lang, 'password')}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                {authTab === 'register' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="auth-district" className="block text-sm font-medium text-slate-700">
                        {translate(lang, 'districtLabel')}
                      </label>
                      <DistrictSelect
                        id="auth-district"
                        value={districtId}
                        onChange={setDistrictId}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                      />
                    </div>

                    {isFarmer ? (
                      <div>
                        <label htmlFor="auth-village" className="block text-sm font-medium text-slate-700">
                          {translate(lang, 'villageLabel')}
                        </label>
                        <input
                          id="auth-village"
                          type="text"
                          value={village}
                          onChange={(e) => setVillage(e.target.value)}
                          placeholder={translate(lang, 'villageLabel')}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900"
                        />
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="auth-btype" className="block text-sm font-medium text-slate-700">
                          {translate(lang, 'buyerTypeLabel')}
                        </label>
                        <select
                          id="auth-btype"
                          value={buyerType}
                          onChange={(e) => setBuyerType(e.target.value)}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                        >
                          <option>Wholesaler</option>
                          <option>Retail Chain</option>
                          <option>Food Processor</option>
                          <option>Exporter</option>
                          <option>Institutional Buyer</option>
                          <option>Direct Consumer</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 min-h-[48px] w-full rounded-lg bg-[#14532D] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0F3F22] disabled:opacity-60"
                >
                  {loading
                    ? '…'
                    : authTab === 'login'
                      ? `${translate(lang, 'signIn')} · ${isFarmer ? translate(lang, 'farmerPortal') : translate(lang, 'buyerPortal')}`
                      : `${translate(lang, 'createAccount')} · ${isFarmer ? translate(lang, 'farmerPortal') : translate(lang, 'buyerPortal')}`}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- Gateway Landing Page ----------------
  return (
    <div className="min-h-screen bg-[#F8FAF8]">
      {/* Clean 3-zone header: Brand with increased logo size — concise links — language selector */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-3.5 shrink-0">
            <img
              src={BRAND_ASSETS.logo}
              alt="AgriConnect AI Emblem"
              className="h-14 w-14 rounded-xl border border-emerald-100 bg-white object-contain p-1 shadow-xs"
            />
            <span className="font-display text-xl font-extrabold tracking-tight text-[#14532D] whitespace-nowrap">
              {translate(lang, 'brand')}
            </span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#portals" className="transition hover:text-[#14532D] whitespace-nowrap">
              {translate(lang, 'farmerPortal')} / {translate(lang, 'buyerPortal')}
            </a>
            {onOpenAiDoctor && (
              <button
                type="button"
                onClick={() => onOpenAiDoctor('diagnosis')}
                className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] transition hover:underline whitespace-nowrap"
              >
                <Stethoscope className="h-4 w-4" />
                AI Disease Detector
              </button>
            )}
            <a href="#crops-directory" className="transition hover:text-[#14532D] whitespace-nowrap">
              {translate(lang, 'navMarket')}
            </a>
            <a href="#user-guide" className="transition hover:text-[#14532D] whitespace-nowrap">
              {translate(lang, 'navGuide')}
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <select
              aria-label="Select platform language"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="min-h-[40px] max-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="mx-auto max-w-7xl px-4 pb-12 pt-10 sm:px-6 lg:px-8">
          <div className="grid items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-semibold text-[#14532D]">{translate(lang, 'freeForFarmers')}</p>
              <h1
                className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                {translate(lang, 'heroHeadline')}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                {translate(lang, 'heroSub')}
              </p>

              <div id="portals" className="mt-8 grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => openPortal('farmer', 'login')}
                  className="group flex flex-col items-start rounded-xl border border-[#14532D] bg-[#14532D] p-5 text-left text-white transition hover:bg-[#0F3F22]"
                >
                  <div className="flex w-full items-center justify-between">
                    <Sprout className="h-6 w-6 text-amber-300" />
                    <span className="text-xs font-medium text-emerald-200">0% Commission</span>
                  </div>
                  <span className="mt-3 font-display text-lg font-bold">{translate(lang, 'farmerPortal')}</span>
                  <span className="mt-1 text-xs text-emerald-100">
                    List crops, receive live AI-voiced bids, track escrow earnings & rewards.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openPortal('buyer', 'login')}
                  className="group flex flex-col items-start rounded-xl border border-slate-300 bg-white p-5 text-left text-slate-900 transition hover:border-[#14532D]"
                >
                  <div className="flex w-full items-center justify-between">
                    <Store className="h-6 w-6 text-[#14532D]" />
                    <span className="text-xs font-medium text-slate-500">Verified Trade</span>
                  </div>
                  <span className="mt-3 font-display text-lg font-bold">{translate(lang, 'buyerPortal')}</span>
                  <span className="mt-1 text-xs text-slate-600">
                    Compete on live lots, discover nearby farms, manage wishlist & receipts.
                  </span>
                </button>
              </div>

              {onOpenAiDoctor && (
                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#14532D]">
                      Unlimited Free Access · No Login Needed
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Detect crop diseases from uploaded photos and talk to Kisan Mitra Voice AI with zero limits.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenAiDoctor('diagnosis')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0F3F22]"
                    >
                      <Stethoscope className="h-3.5 w-3.5 text-amber-300" />
                      AI Disease Scan
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAiDoctor('mitra')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 text-xs font-semibold text-[#14532D] transition hover:bg-emerald-50"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      Voice Assistant
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                <img
                  src={BRAND_ASSETS.hero}
                  alt="Indian farmers trading fresh produce in a sunlit direct harvest market pavilion"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-6 text-white">
                  <p className="text-xs font-medium text-amber-300">
                    {INDIAN_STATES.length} States &amp; UTs · {DISTRICTS.length} APMC Hubs · 32 Crops · 23 Languages
                  </p>
                  <p className="mt-1 text-sm text-white/95">
                    {translate(lang, 'tagline')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column Platform Capabilities Strip */}
          <div className="mt-10 grid gap-4 border-y border-slate-200 py-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3">
              <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-[#14532D]" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Stock-Style LiveBid Engine</p>
                <p className="mt-0.5 text-xs text-slate-600">Instant bid ladder, anti-sniping timer, and celebratory winner alerts.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mic className="mt-0.5 h-5 w-5 shrink-0 text-[#14532D]" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Unlimited Voice AI &amp; Crop Doctor</p>
                <p className="mt-0.5 text-xs text-slate-600">Unlimited 23-language voice assistant, photo disease detection, and hands-free bidding.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#14532D]" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Nearby Farm Discovery</p>
                <p className="mt-0.5 text-xs text-slate-600">GPS map with 5–100 km filters and privacy-protected public zones.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#14532D]" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Automated Invoices &amp; Reports</p>
                <p className="mt-0.5 text-xs text-slate-600">HSN-coded PDF/HTML order invoices, Excel/Tally CSV exports, and SHA-256 transaction reports.</p>
              </div>
            </div>
          </div>
        </section>

        {/* 32-Crop & All-India District Directory */}
        <section id="crops-directory" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{translate(lang, 'cropDirectoryTitle')}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {translate(lang, 'cropDirectorySub')}
              </p>
            </div>
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              {filteredCrops.length} / {CROPS.length}
            </p>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={cropQuery}
                onChange={(e) => setCropQuery(e.target.value)}
                placeholder={translate(lang, 'searchCrops')}
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm"
              />
            </div>
            <select
              aria-label="Filter by Indian state"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter('');
              }}
              className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">{translate(lang, 'allStates')}</option>
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <DistrictSelect
              ariaLabel="Filter by district"
              value={districtFilter}
              onChange={setDistrictFilter}
              includeAllOption
              allLabel={translate(lang, 'allDistricts')}
              stateFilter={stateFilter}
              showMandi
            />
            <select
              aria-label="Filter by crop category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm capitalize"
            >
              <option value="">{translate(lang, 'allCategories')}</option>
              {Array.from(new Set(CROPS.map((c) => c.category))).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(showAllCrops ? filteredCrops : filteredCrops.slice(0, 12)).map((crop) => (
              <div
                key={crop.slug}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-emerald-300"
              >
                <CropPhoto cropSlug={crop.slug} lang={lang} className="h-36 w-full" />
                <div className="p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-semibold text-slate-900">{getCropName(crop.slug, lang)}</h3>
                    <span className="font-mono text-sm font-bold text-[#14532D] tabular-nums">₹{crop.modal}/kg</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {crop.category} · {crop.season} · {crop.inspectionHours}h
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">{crop.note}</p>
                </div>
              </div>
            ))}
          </div>
          {filteredCrops.length > 12 && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowAllCrops((v) => !v)}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-[#14532D] hover:text-[#14532D]"
              >
                {showAllCrops ? 'Show Top 12' : `Show All ${filteredCrops.length} Crops`}
              </button>
              <button
                type="button"
                onClick={() => openPortal('buyer', 'register')}
                className="min-h-[44px] rounded-lg bg-[#14532D] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F3F22]"
              >
                {translate(lang, 'enterBuyer')}
              </button>
            </div>
          )}
        </section>

        {/* User Guide & Platform Information */}
        <section id="user-guide" className="border-t border-slate-200 bg-white py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 text-[#14532D]" />
              <h2 className="text-2xl font-bold text-slate-900">{translate(lang, 'guideTitle')}</h2>
            </div>
            <p className="mt-2 max-w-3xl text-sm text-slate-600">
              AgriConnect AI removes commission middlemen by combining a live multi-buyer auction floor with AgriShield quality verification and escrow settlement.
            </p>
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-5">
                <p className="text-xs font-semibold text-[#14532D]">01. For Farmers (Free Forever)</p>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">List Harvest & Hear Live Bids</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Register free in the Farmer Portal, select your district and crop, run the AgriShield AI scan to generate a QR Quality Passport, and listen to incoming buyer bids spoken in your chosen language before accepting the best net offer.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-5">
                <p className="text-xs font-semibold text-[#14532D]">02. For Buyers (Verified Sourcing)</p>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">Discover Farms, Save Wishlist & Bid</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Register in the Buyer Portal, fund your prepaid escrow wallet when ready, discover nearby farmers on the interactive map, save lots to your permanent Wishlist, place typed or voice bids, and inspect produce on arrival.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-5">
                <p className="text-xs font-semibold text-[#14532D]">03. Automated Invoices &amp; Transaction Reports</p>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">Instant HSN Invoices &amp; Financial Statements</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Every winning bid locks funds in escrow and automatically generates a 0%-commission HSN agricultural invoice with QR Quality Passport &amp; SHA-256 verification. Farmers and buyers can preview, print/save PDF invoices, and export date-filtered transaction reports (HTML &amp; Excel/Tally CSV) anytime.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#14532D] py-6 text-center text-xs text-emerald-100">
        © {new Date().getFullYear()} AgriConnect AI · AgriShield Direct Agricultural Trading Platform
      </footer>
    </div>
  );
}
