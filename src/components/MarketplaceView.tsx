import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Heart,
  MapPin,
  Mic,
  MicOff,
  Search,
  ShieldCheck,
  TrendingUp,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import { apiRequest } from '../api';
import { CROPS, CROP_MAP } from '../data/crops';
import { DISTRICT_MAP, INDIAN_STATES } from '../data/districts';
import { getCropName, LANG_MAP, translate } from '../data/i18n';
import type { BidWinEvent, ListingItem, LiveBidEvent, UserProfile } from '../types';
import { speakInLanguage, startVoiceRecognition, type SpeechRecognitionHandle } from '../utils/sound';
import { CropPhoto, QrPassportImage } from './CropPhoto';
import { DistrictSelect } from './DistrictSelect';

interface MarketplaceViewProps {
  user: UserProfile;
  lang: string;
  listings: ListingItem[];
  wishlistIds: Set<number>;
  recentBids: LiveBidEvent[];
  initialListingId?: number | null;
  onToggleWishlist: (listingId: number) => void;
  onRefreshAll: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onBidWon: (event: BidWinEvent) => void;
  onInspectProfile: (userId: number) => void;
  onOpenPayments: () => void;
  notify: (msg: string, isError?: boolean) => void;
}

export function MarketplaceView({
  user,
  lang,
  listings,
  wishlistIds,
  recentBids,
  initialListingId,
  onToggleWishlist,
  onRefreshAll,
  onUserUpdated,
  onBidWon,
  onInspectProfile,
  onOpenPayments,
  notify,
}: MarketplaceViewProps) {
  const [search, setSearch] = useState('');
  const [cropFilter, setCropFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(initialListingId || null);
  const [detail, setDetail] = useState<ListingItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Bid form
  const [bidPrice, setBidPrice] = useState('');
  const [placingBid, setPlacingBid] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceHandle, setVoiceHandle] = useState<SpeechRecognitionHandle | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (initialListingId) setSelectedId(initialListingId);
  }, [initialListingId]);

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  async function loadDetail(id: number) {
    setLoadingDetail(true);
    try {
      const res = await apiRequest<{ listing: ListingItem }>(`/listings/${id}`);
      setDetail(res.listing);
      const suggested = (res.listing.top_bid ?? res.listing.reserve_price) + 1;
      setBidPrice(String(Math.round(suggested * 100) / 100));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load listing', true);
    } finally {
      setLoadingDetail(false);
    }
  }

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    } else {
      setDetail(null);
    }
  }, [selectedId, listings]);

  const filtered = listings.filter((l) => {
    const crop = CROP_MAP[l.crop_slug];
    const locName = getCropName(l.crop_slug, lang);
    const dist = DISTRICT_MAP[l.district_id];
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      (crop?.name || l.crop_slug).toLowerCase().includes(q) ||
      locName.toLowerCase().includes(q) ||
      l.variety.toLowerCase().includes(q) ||
      l.farmer_name.toLowerCase().includes(q) ||
      (dist?.name || l.district_id).toLowerCase().includes(q) ||
      (dist?.state || '').toLowerCase().includes(q);
    const matchCrop = !cropFilter || l.crop_slug === cropFilter;
    const matchState = !stateFilter || dist?.state === stateFilter;
    const matchDist = !districtFilter || l.district_id === districtFilter;
    const matchGrade = !gradeFilter || l.grade === gradeFilter;
    return matchQ && matchCrop && matchState && matchDist && matchGrade;
  });

  async function submitBid(e?: FormEvent, overridePrice?: number) {
    e?.preventDefault();
    if (!detail) return;
    const val = overridePrice ?? Number(bidPrice);
    if (!Number.isFinite(val) || val <= 0) {
      notify('Enter a valid bid rate per kg.', true);
      return;
    }
    setPlacingBid(true);
    try {
      const res = await apiRequest<{
        listing: ListingItem;
        user: UserProfile;
        meter: { label: string };
      }>(`/listings/${detail.id}/bids`, {
        method: 'POST',
        body: { price: val, idem: `${user.id}-${detail.id}-${val}-${Date.now()}` },
      });
      setDetail(res.listing);
      onUserUpdated(res.user);
      setBidPrice(String(Math.round((val + 1) * 100) / 100));
      notify(`Bid ₹${val}/kg placed (${res.meter.label}) — farmer notified live!`);
      onRefreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bid could not be placed', true);
    } finally {
      setPlacingBid(false);
    }
  }

  function handleVoiceBid() {
    if (voiceListening && voiceHandle) {
      voiceHandle.stop();
      setVoiceListening(false);
      setVoiceHandle(null);
      return;
    }
    setVoiceListening(true);
    const h = startVoiceRecognition(
      lang,
      (transcript) => {
        const match = transcript.match(/(\d+(?:\.\d+)?)/);
        if (match) {
          const spokenNum = Number(match[1]);
          setBidPrice(String(spokenNum));
          notify(`Voice captured: ₹${spokenNum}/kg. Submitting bid…`);
          submitBid(undefined, spokenNum);
        } else {
          notify(`Heard "${transcript}". Say a number like "28 rupees" to place a voice bid.`, true);
        }
      },
      (err) => notify(err, true),
      () => {
        setVoiceListening(false);
        setVoiceHandle(null);
      }
    );
    if (!h) setVoiceListening(false);
    else setVoiceHandle(h);
  }

  async function handleAcceptBid(bidId: number) {
    try {
      const res = await apiRequest<{ win: BidWinEvent; user: UserProfile }>(`/bids/${bidId}/accept`, {
        method: 'POST',
        body: {},
      });
      onUserUpdated(res.user);
      onBidWon(res.win);
      onRefreshAll();
      if (selectedId) loadDetail(selectedId);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not accept bid', true);
    }
  }

  async function handleRejectBid(bidId: number) {
    try {
      await apiRequest(`/bids/${bidId}/reject`, { method: 'POST', body: {} });
      notify('Bid declined and buyer escrow hold released.');
      if (selectedId) loadDetail(selectedId);
      onRefreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not decline bid', true);
    }
  }

  function formatCountdown(closesAt: number) {
    const secs = Math.max(0, Math.floor((closesAt - nowMs) / 1000));
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${h}h ${m}m ${s}s`;
  }

  // ---------------- Live Bidding Room Detail View ----------------
  if (selectedId && detail) {
    const crop = CROP_MAP[detail.crop_slug];
    const dist = DISTRICT_MAP[detail.district_id];
    const isOwnerFarmer = user.role === 'farmer' && user.id === detail.farmer_id;
    const isBuyer = user.role === 'buyer';
    const isSaved = wishlistIds.has(detail.id);
    const passportUrl = `${window.location.origin}/?passport=${detail.passport_hash}`;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Marketplace
          </button>

          <div className="flex items-center gap-2">
            {isBuyer && (
              <button
                type="button"
                onClick={() => onToggleWishlist(detail.id)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition ${
                  isSaved
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-600 text-rose-600' : ''}`} />
                {isSaved ? translate(lang, 'savedWishlist') : translate(lang, 'addToWishlist')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onInspectProfile(detail.farmer_id)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <UserIcon className="h-4 w-4 text-[#14532D]" />
              Farmer Profile ({detail.farmer_name})
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Produce & AgriShield Passport */}
          <div className="space-y-5 lg:col-span-5">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <CropPhoto cropSlug={detail.crop_slug} customUrl={detail.photo_url} lang={lang} className="h-56 w-full" />
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">
                      {getCropName(detail.crop_slug, lang)} · {detail.variety}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Grade {detail.grade} · {detail.qty.toLocaleString('en-IN')} {detail.unit} · {dist ? `${dist.name}, ${dist.state}` : detail.district_id} · {detail.harvest_date}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold ${
                      detail.status === 'OPEN' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {detail.status}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-200 pt-4">
                  <div>
                    <p className="text-[11px] text-slate-500">{translate(lang, 'topBid')}</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-[#14532D] tabular-nums">
                      {detail.top_bid ? `₹${detail.top_bid}` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{translate(lang, 'reservePrice')}</p>
                    <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                      ₹{detail.reserve_price}/kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{translate(lang, 'mandiRate')}</p>
                    <p className="mt-0.5 font-mono text-base font-semibold text-slate-700 tabular-nums">
                      ₹{detail.modal_price}/kg
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                    Closes in <strong className="font-mono tabular-nums">{formatCountdown(detail.closes_at)}</strong>
                  </span>
                  <span>{detail.bid_count} bids logged</span>
                </div>
              </div>
            </div>

            {/* AgriShield Digital Quality Passport */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#14532D]" />
                  <h3 className="text-sm font-bold text-slate-900">AgriShield Digital Quality Passport</h3>
                </div>
                <span className="font-mono text-[11px] text-slate-500">#{detail.passport_hash.slice(0, 10)}</span>
              </div>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                <QrPassportImage value={passportUrl} size={108} />
                <div className="space-y-1.5 text-xs text-slate-600">
                  <p>
                    <strong className="text-slate-900">Assistive Grade:</strong> Grade {detail.scan?.grade || detail.grade} · Confidence{' '}
                    {Math.round((detail.scan?.confidence || 0.9) * 100)}%
                  </p>
                  <p>
                    <strong className="text-slate-900">Defect Severity:</strong> {detail.scan?.severity ?? 8}/100{' '}
                    {detail.scan?.defects?.length ? `(${detail.scan.defects.join(', ')})` : '(No visible defects)'}
                  </p>
                  {detail.scan?.disease_name && (
                    <p>
                      <strong className="text-slate-900">AI Disease Check:</strong> {detail.scan.disease_name}
                      {detail.scan.pathogen_type && detail.scan.pathogen_type !== 'Healthy'
                        ? ` (${detail.scan.pathogen_type})`
                        : ''}
                    </p>
                  )}
                  <p className="leading-relaxed text-slate-500">
                    {detail.scan?.summary || 'Verified harvest passport anchored to seller trust score.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Bidding Controls & Order Book */}
          <div className="space-y-5 lg:col-span-7">
            {isBuyer && detail.status === 'OPEN' && (
              <div className="rounded-xl border border-emerald-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Place Competitive Live Bid</h3>
                    <p className="text-xs text-slate-500">
                      Available Wallet: <strong className="font-mono text-slate-900 tabular-nums">₹{user.available.toLocaleString('en-IN')}</strong> · Needed for ₹{bidPrice || 0}/kg:{' '}
                      <strong className="font-mono text-[#14532D] tabular-nums">
                        ₹{Math.round((Number(bidPrice) || 0) * detail.qty).toLocaleString('en-IN')}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPayments}
                    className="text-xs font-semibold text-[#14532D] underline underline-offset-2"
                  >
                    + Add Wallet Funds
                  </button>
                </div>

                <form onSubmit={submitBid} className="mt-4 flex flex-wrap items-center gap-2.5">
                  <input
                    type="number"
                    step="0.5"
                    min={detail.reserve_price}
                    value={bidPrice}
                    onChange={(e) => setBidPrice(e.target.value)}
                    aria-label="Bid price per kg"
                    className="min-h-[44px] w-36 rounded-lg border border-slate-300 px-3 font-mono text-base font-bold text-slate-900 tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                  {[1, 2, 5].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      onClick={() => setBidPrice(String(Math.round(((Number(bidPrice) || detail.reserve_price) + inc) * 100) / 100))}
                      className="min-h-[44px] rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      +₹{inc}
                    </button>
                  ))}
                  <button
                    type="submit"
                    disabled={placingBid}
                    className="min-h-[44px] flex-1 rounded-lg bg-[#14532D] px-5 text-sm font-semibold text-white transition hover:bg-[#0F3F22] disabled:opacity-60"
                  >
                    {placingBid ? 'Placing Bid…' : translate(lang, 'placeBid')}
                  </button>
                  <button
                    type="button"
                    onClick={handleVoiceBid}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition ${
                      voiceListening
                        ? 'border-red-300 bg-red-50 text-red-700'
                        : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    {voiceListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    {voiceListening ? 'Listening…' : translate(lang, 'voiceBid')}
                  </button>
                </form>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Live Order Book & Bid Comparison</h3>
                  <p className="text-xs text-slate-500">
                    Compare buyer trust, distance-adjusted net price, and Fair Price Meter before deciding.
                  </p>
                </div>
                {loadingDetail && <span className="text-xs text-slate-400">Refreshing…</span>}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="px-4 py-3">Buyer</th>
                      <th className="px-4 py-3 text-right">Bid / kg</th>
                      <th className="px-4 py-3 text-right">Net / kg</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3">Fair Meter</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(detail.bids || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                          No bids placed yet. Reserve price is ₹{detail.reserve_price}/kg.
                        </td>
                      </tr>
                    ) : (
                      (detail.bids || []).map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => onInspectProfile(b.buyer_id)}
                              className="font-semibold text-slate-900 hover:text-[#14532D] hover:underline"
                            >
                              {b.buyer_name}
                            </button>
                            <p className="text-xs text-slate-500">
                              {b.buyer_type} · Trust {b.buyer_trust}/100 · {b.distance_km} km
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#14532D] tabular-nums">
                            ₹{b.price}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                            ₹{b.net_price}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            ₹{b.total_amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-xs font-semibold ${
                                b.meter.label === 'Excellent'
                                  ? 'text-emerald-700'
                                  : b.meter.label === 'Fair'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              {b.meter.label} ({Math.round(b.meter.ratio * 100)}%)
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isOwnerFarmer && b.status === 'ACTIVE' && detail.status === 'OPEN' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleAcceptBid(b.id)}
                                  className="min-h-[34px] rounded-md bg-[#14532D] px-3 text-xs font-semibold text-white hover:bg-[#0F3F22]"
                                >
                                  {translate(lang, 'acceptBid')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectBid(b.id)}
                                  className="min-h-[34px] rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                                >
                                  {translate(lang, 'rejectBid')}
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`text-xs font-semibold ${
                                  b.status === 'ACCEPTED'
                                    ? 'text-emerald-700'
                                    : b.status === 'ACTIVE'
                                      ? 'text-slate-900'
                                      : 'text-slate-400'
                                }`}
                              >
                                {b.status}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- Marketplace Grid View ----------------
  const myFarmerBids = user.role === 'farmer' ? recentBids.filter((b) => b.farmerId === user.id) : recentBids;

  return (
    <div className="space-y-6">
      {/* Live Bid Feed Banner for Farmer & Buyer awareness */}
      {myFarmerBids.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#14532D]" />
              <h3 className="text-sm font-bold text-[#14532D]">
                {translate(lang, 'newBidAlert')}
              </h3>
            </div>
            <span className="text-xs text-emerald-800">{translate(lang, 'liveBidding')}</span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {myFarmerBids.slice(0, 3).map((ev) => (
              <div
                key={`${ev.bidId}-${ev.timestamp}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200/80 bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {getCropName(ev.cropSlug, lang)} · <span className="font-mono text-[#14532D]">₹{ev.price}/kg</span>
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {ev.buyerName} · {ev.districtName}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Speak bid alert"
                    onClick={() => {
                      const tmpl = LANG_MAP[lang]?.t.bidSpeechTemplate || LANG_MAP.en.t.bidSpeechTemplate;
                      speakInLanguage(
                        tmpl
                          .replace('{crop}', getCropName(ev.cropSlug, lang))
                          .replace('{price}', String(ev.price))
                          .replace('{buyer}', ev.buyerName),
                        lang
                      );
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(ev.listingId)}
                    className="min-h-[32px] rounded-md bg-[#14532D] px-2.5 text-xs font-semibold text-white hover:bg-[#0F3F22]"
                  >
                    {translate(lang, 'viewLiveBids')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters Toolbar (All-India States + Districts) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={translate(lang, 'searchCrops')}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            aria-label="Filter by crop"
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="">{translate(lang, 'allCategories')} (32)</option>
            {CROPS.map((c) => (
              <option key={c.slug} value={c.slug}>
                {getCropName(c.slug, lang)}
              </option>
            ))}
          </select>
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
          />
          <select
            aria-label="Filter by grade"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="">{translate(lang, 'allGrades')}</option>
            <option value="A">Grade A</option>
            <option value="B">Grade B</option>
            <option value="C">Grade C</option>
          </select>
        </div>
      </div>

      {/* Lots Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-900">No open auction lots match your filters.</p>
          <p className="mt-1 text-sm text-slate-500">Clear filters to browse all active harvests across India.</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((lot) => {
            const crop = CROP_MAP[lot.crop_slug];
            const dist = DISTRICT_MAP[lot.district_id];
            const isSaved = wishlistIds.has(lot.id);
            const isMine = user.role === 'farmer' && lot.farmer_id === user.id;

            return (
              <article
                key={lot.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-emerald-300"
              >
                <div className="relative">
                  <CropPhoto cropSlug={lot.crop_slug} customUrl={lot.photo_url} lang={lang} className="h-44 w-full" />
                  {user.role === 'buyer' && (
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(lot.id)}
                      aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                      className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-xs transition hover:scale-105"
                    >
                      <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-600 text-rose-600' : ''}`} />
                    </button>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {getCropName(lot.crop_slug, lang)}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-emerald-800">
                      Grade {lot.grade}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-500">
                    {lot.variety} · {lot.qty.toLocaleString('en-IN')} {lot.unit} ·{' '}
                    <span className="inline-flex items-center gap-0.5">
                      <MapPin className="inline h-3 w-3" />
                      {dist ? `${dist.name}, ${dist.state}` : lot.district_id}
                    </span>
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-3 border-y border-slate-100 py-3">
                    <div>
                      <p className="text-[11px] text-slate-500">{translate(lang, 'topBid')}</p>
                      <p className="font-mono text-base font-bold text-[#14532D] tabular-nums">
                        {lot.top_bid ? `₹${lot.top_bid}/kg` : `₹${lot.reserve_price}/kg`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">{translate(lang, 'mandiRate')}</p>
                      <p className="font-mono text-sm font-medium text-slate-700 tabular-nums">
                        ₹{lot.modal_price}/kg
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => onInspectProfile(lot.farmer_id)}
                      className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#14532D] hover:underline"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {lot.farmer_name} · {lot.farmer_trust}/100
                    </button>
                    <span className="font-mono text-[11px] text-slate-500">{lot.bid_count}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedId(lot.id)}
                    className={`mt-4 min-h-[42px] w-full rounded-lg px-4 text-sm font-semibold transition ${
                      isMine
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-[#14532D] text-white hover:bg-[#0F3F22]'
                    }`}
                  >
                    {isMine ? translate(lang, 'viewLiveBids') : translate(lang, 'bidNow')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
