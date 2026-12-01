import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, CheckCircle2, ShieldCheck, Sparkles, Sprout } from 'lucide-react';
import { apiRequest } from '../api';
import { CROPS, CROP_MAP } from '../data/crops';
import { DISTRICT_MAP } from '../data/districts';
import { getCropName, translate } from '../data/i18n';
import type { ListingItem, ScanResult, UserProfile } from '../types';
import { CropPhoto, QrPassportImage } from './CropPhoto';
import { DistrictSelect } from './DistrictSelect';
import { prepareImageForAi } from '../utils/image';

interface SellProduceViewProps {
  user: UserProfile;
  lang: string;
  myListings: ListingItem[];
  onListingCreated: (listing: ListingItem) => void;
  onOpenListing: (listingId: number) => void;
  notify: (msg: string, isError?: boolean) => void;
}

export function SellProduceView({
  user,
  lang,
  myListings,
  onListingCreated,
  onOpenListing,
  notify,
}: SellProduceViewProps) {
  const [cropSlug, setCropSlug] = useState('tomato');
  const [districtId, setDistrictId] = useState(user.district_id || 'kolar');
  const [variety, setVariety] = useState('Farm Fresh Grade A');
  const [qty, setQty] = useState('600');
  const [reservePrice, setReservePrice] = useState('20');
  const [expectedPrice, setExpectedPrice] = useState('25');
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>('A');
  const [hours, setHours] = useState('24');
  const [harvestDate, setHarvestDate] = useState(new Date().toISOString().slice(0, 10));
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [published, setPublished] = useState<ListingItem | null>(null);

  const selectedCrop = CROP_MAP[cropSlug] || CROPS[0];

  function handleCropChange(nextSlug: string) {
    setCropSlug(nextSlug);
    const info = CROP_MAP[nextSlug];
    if (info) {
      setReservePrice(String(Math.max(1, Math.round(info.modal * 0.92))));
      setExpectedPrice(String(Math.round(info.modal * 1.12)));
    }
    setScanResult(null);
  }

  async function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const prepared = await prepareImageForAi(file, 1280, 0.84);
      setPhotoDataUrl(prepared);
      setScanResult(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Please pick a valid photo.', true);
    }
  }

  async function runAgriShieldScan() {
    setScanning(true);
    try {
      const res = await apiRequest<{ scan: ScanResult }>('/ai/defect-scan', {
        method: 'POST',
        body: { crop_slug: cropSlug, image_base64: photoDataUrl, lang },
      });
      setScanResult(res.scan);
      setGrade(res.scan.grade);
      notify(`AgriShield AI scan complete — Grade ${res.scan.grade} · ${res.scan.disease_name || 'Checked'}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Scan unavailable right now', true);
    } finally {
      setScanning(false);
    }
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ listing: ListingItem }>('/listings', {
        method: 'POST',
        body: {
          crop_slug: cropSlug,
          district_id: districtId,
          variety,
          qty: Number(qty),
          reserve_price: Number(reservePrice),
          expected_price: Number(expectedPrice),
          grade,
          hours: Number(hours),
          harvest_date: harvestDate,
          photo_url: photoDataUrl || selectedCrop.image,
          scan: scanResult || undefined,
        },
      });
      setPublished(res.listing);
      onListingCreated(res.listing);
      notify(`${selectedCrop.name} listed live with AgriShield QR Passport!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to publish listing', true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handlePublish} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{translate(lang, 'publishLot')}</h2>
              <p className="text-xs text-slate-500">{translate(lang, 'freeForFarmers')}</p>
            </div>
            <Sprout className="h-5 w-5 text-[#14532D]" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sell-crop" className="block text-xs font-semibold text-slate-700">
                {translate(lang, 'navSell')} (32)
              </label>
              <select
                id="sell-crop"
                value={cropSlug}
                onChange={(e) => handleCropChange(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {CROPS.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {getCropName(c.slug, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sell-dist" className="block text-xs font-semibold text-slate-700">
                {translate(lang, 'districtLabel')}
              </label>
              <DistrictSelect
                id="sell-dist"
                value={districtId}
                onChange={setDistrictId}
                showMandi
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sell-qty" className="block text-xs font-semibold text-slate-700">
                Quantity (kg)
              </label>
              <input
                id="sell-qty"
                type="number"
                min={10}
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sell-res" className="block text-xs font-semibold text-slate-700">
                Reserve Price (₹/kg)
              </label>
              <input
                id="sell-res"
                type="number"
                step="0.5"
                min={1}
                required
                value={reservePrice}
                onChange={(e) => setReservePrice(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sell-exp" className="block text-xs font-semibold text-slate-700">
                Target Price (₹/kg)
              </label>
              <input
                id="sell-exp"
                type="number"
                step="0.5"
                min={1}
                required
                value={expectedPrice}
                onChange={(e) => setExpectedPrice(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sell-var" className="block text-xs font-semibold text-slate-700">
                Variety / Lot Label
              </label>
              <input
                id="sell-var"
                type="text"
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="sell-date" className="block text-xs font-semibold text-slate-700">
                Harvest Date
              </label>
              <input
                id="sell-date"
                type="date"
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="sell-hrs" className="block text-xs font-semibold text-slate-700">
                Auction Window
              </label>
              <select
                id="sell-hrs"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="12">12 Hours</option>
                <option value="24">24 Hours</option>
                <option value="48">48 Hours</option>
                <option value="72">72 Hours</option>
              </select>
            </div>
          </div>

          {/* Photo upload + AgriShield AI Scan */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">AgriShield AI Produce Scan (Optional Photo)</p>
                <p className="text-xs text-slate-500">
                  Upload a fresh lot photo for assistive AI defect detection and Grade A/B/C verification.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Camera className="h-3.5 w-3.5" />
                  Upload Photo
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="sr-only" />
                </label>
                <button
                  type="button"
                  onClick={runAgriShieldScan}
                  disabled={scanning}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {scanning ? 'Scanning…' : translate(lang, 'runAiScan')}
                </button>
              </div>
            </div>

            {scanResult && (
              <div className="mt-3 space-y-2 rounded-lg border border-emerald-200 bg-white p-3.5 text-xs text-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#14532D]">
                    Assistive Grade {scanResult.grade} · Severity {scanResult.severity}/100 · Confidence{' '}
                    {Math.round(scanResult.confidence * 100)}%
                  </p>
                  {scanResult.disease_name && (
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        scanResult.health_status === 'HEALTHY'
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-orange-50 text-orange-900'
                      }`}
                    >
                      {scanResult.disease_name}
                      {scanResult.pathogen_type && scanResult.pathogen_type !== 'Healthy'
                        ? ` (${scanResult.pathogen_type})`
                        : ''}
                    </span>
                  )}
                </div>
                <p className="text-slate-600">{scanResult.summary}</p>
                {scanResult.defects?.length > 0 && (
                  <p className="text-[11px] text-slate-600">
                    <strong className="text-slate-800">Observed Issues:</strong> {scanResult.defects.join(', ')}
                  </p>
                )}
                {scanResult.treatment_tips && scanResult.treatment_tips.length > 0 && (
                  <div className="rounded-md bg-slate-50 p-2 text-[11px] text-slate-700">
                    <strong className="text-slate-900">AI Handling &amp; Treatment Tips:</strong>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {scanResult.treatment_tips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">Declared Grade:</span>
              {(['A', 'B', 'C'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition ${
                    grade === g ? 'bg-[#14532D] text-white' : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  Grade {g}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[46px] w-full rounded-lg bg-[#14532D] px-6 text-sm font-semibold text-white transition hover:bg-[#0F3F22] disabled:opacity-60"
          >
            {submitting ? 'Publishing Live Lot…' : translate(lang, 'publishLot')}
          </button>
        </form>

        {/* Right Preview & Published Confirmation */}
        <div className="space-y-5 lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <CropPhoto cropSlug={cropSlug} lang={lang} customUrl={photoDataUrl || undefined} className="h-48 w-full" />
            <div className="p-5">
              <p className="text-xs font-semibold text-[#14532D]">{translate(lang, 'mandiRate')}</p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">{getCropName(selectedCrop.slug, lang)}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {translate(lang, 'mandiRate')}: <strong className="font-mono text-slate-900">₹{selectedCrop.modal}/kg</strong> · ₹
                {selectedCrop.priceLow}–₹{selectedCrop.priceHigh}/kg · {selectedCrop.inspectionHours}h
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{selectedCrop.note}</p>
            </div>
          </div>

          {published && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#14532D]">
                <CheckCircle2 className="h-5 w-5" />
                Live Lot #{published.id} Published!
              </div>
              <div className="mt-3 flex items-center gap-4">
                <QrPassportImage value={`${window.location.origin}/?passport=${published.passport_hash}`} size={92} />
                <div className="space-y-1 text-xs text-slate-700">
                  <p className="font-semibold">Passport #{published.passport_hash.slice(0, 12)}</p>
                  <p>Buyers across all Indian states &amp; 65+ mandi hubs can bid immediately.</p>
                  <button
                    type="button"
                    onClick={() => onOpenListing(published.id)}
                    className="mt-2 inline-flex min-h-[34px] items-center rounded-md bg-[#14532D] px-3.5 text-xs font-semibold text-white"
                  >
                    {translate(lang, 'viewLiveBids')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Farmer's Own Listings Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#14532D]" />
            <h3 className="text-base font-bold text-slate-900">Your Harvest Listings & Incoming Bids</h3>
          </div>
          <span className="font-mono text-xs text-slate-500">{myListings.length} lots</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">Crop & Variety</th>
                <th className="px-4 py-3">District</th>
                <th className="px-4 py-3 text-right">Quantity</th>
                <th className="px-4 py-3 text-right">Reserve</th>
                <th className="px-4 py-3 text-right">Top Bid</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {myListings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                    You have not listed a crop yet. Use the form above to publish your first lot free!
                  </td>
                </tr>
              ) : (
                myListings.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {getCropName(l.crop_slug, lang)}{' '}
                      <span className="font-normal text-slate-500">· Grade {l.grade}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {DISTRICT_MAP[l.district_id]
                        ? `${DISTRICT_MAP[l.district_id].name}, ${DISTRICT_MAP[l.district_id].state}`
                        : l.district_id}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{l.qty} kg</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">₹{l.reserve_price}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#14532D] tabular-nums">
                      {l.top_bid ? `₹${l.top_bid} (${l.bid_count})` : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">{l.status}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenListing(l.id)}
                        className="min-h-[34px] rounded-md bg-[#14532D] px-3 text-xs font-semibold text-white hover:bg-[#0F3F22]"
                      >
                        {translate(lang, 'viewLiveBids')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
