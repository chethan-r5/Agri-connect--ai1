import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  LocateFixed,
  MapPin,
  PlusCircle,
  Shield,
  Star,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import { CROPS } from '../data/crops';
import { DISTRICTS, DISTRICT_MAP } from '../data/districts';
import { getCropName, LANGUAGES, translate } from '../data/i18n';
import type { BuyingRequest, ListingItem, ReviewItem, UserProfile } from '../types';
import { CropPhoto } from './CropPhoto';
import { DistrictSelect } from './DistrictSelect';

interface ProfileViewProps {
  user: UserProfile;
  uiLang: string;
  onUserUpdated: (user: UserProfile) => void;
  onLangChange: (lang: string) => void;
  onOpenListing: (listingId: number) => void;
  notify: (msg: string, isError?: boolean) => void;
}

export function ProfileView({
  user,
  uiLang,
  onUserUpdated,
  onLangChange,
  onOpenListing,
  notify,
}: ProfileViewProps) {
  const [name, setName] = useState(user.name);
  const [lang, setLang] = useState(user.lang || uiLang);
  const [districtId, setDistrictId] = useState(user.district_id);
  const [village, setVillage] = useState(user.village);
  const [lat, setLat] = useState(user.lat);
  const [lng, setLng] = useState(user.lng);
  const [bio, setBio] = useState(user.bio);
  const [photoUrl, setPhotoUrl] = useState(user.photo_url);
  const [showExact, setShowExact] = useState(user.show_exact_location);
  const [showPhone, setShowPhone] = useState(user.show_phone_public);

  // Farmer fields
  const [farmSize, setFarmSize] = useState(String(user.farm_size_acres || 0));
  const [irrigation, setIrrigation] = useState(user.irrigation_type || 'Drip + Borewell');
  const [farmingType, setFarmingType] = useState(user.farming_type || 'Sustainable / GAP');
  const [cropsGrown, setCropsGrown] = useState<string[]>(user.crops_grown || []);

  // Buyer fields
  const [buyerType, setBuyerType] = useState(user.buyer_type || 'Wholesaler');
  const [gstNumber, setGstNumber] = useState(user.gst_number || '');
  const [buyingPrefs, setBuyingPrefs] = useState<string[]>(user.buying_preferences || []);

  // Buying requests & reviews
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [myListings, setMyListings] = useState<ListingItem[]>([]);
  const [buyingRequests, setBuyingRequests] = useState<BuyingRequest[]>([]);
  const [reqCrop, setReqCrop] = useState('tomato');
  const [reqQty, setReqQty] = useState('500');
  const [reqPrice, setReqPrice] = useState('24');
  const [reqNotes, setReqNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [reqBusy, setReqBusy] = useState(false);

  async function loadPublicSelf() {
    try {
      const res = await apiRequest<{
        reviews: ReviewItem[];
        listings: ListingItem[];
        buyingRequests: BuyingRequest[];
      }>(`/users/${user.id}/public`);
      setReviews(res.reviews || []);
      setMyListings(res.listings || []);
      setBuyingRequests(res.buyingRequests || []);
    } catch {
      // Ignore if initial load fails
    }
  }

  useEffect(() => {
    loadPublicSelf();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please choose an image file (JPG, PNG, or WebP).', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPhotoUrl(canvas.toDataURL('image/jpeg', 0.8));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function detectGps() {
    if (!navigator.geolocation) {
      notify('GPS geolocation is not supported in this browser.', true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Math.round(pos.coords.latitude * 10000) / 10000);
        setLng(Math.round(pos.coords.longitude * 10000) / 10000);
        notify('Location coordinates updated from GPS. Save profile to persist.');
      },
      () => notify('Could not access GPS location. You can select your district manually.', true),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  function toggleCropSelection(slug: string, list: string[], setter: (v: string[]) => void) {
    if (list.includes(slug)) {
      setter(list.filter((s) => s !== slug));
    } else if (list.length < 12) {
      setter([...list, slug]);
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/profile', {
        method: 'PUT',
        body: {
          name,
          lang,
          district_id: districtId,
          village,
          lat,
          lng,
          bio,
          photo_url: photoUrl,
          show_exact_location: showExact,
          show_phone_public: showPhone,
          farm_size_acres: Number(farmSize) || 0,
          irrigation_type: irrigation,
          farming_type: farmingType,
          crops_grown: cropsGrown,
          buyer_type: buyerType,
          gst_number: gstNumber,
          buying_preferences: buyingPrefs,
        },
      });
      onUserUpdated(res.user);
      onLangChange(res.user.lang);
      notify('Profile updated and saved permanently.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save profile.', true);
    } finally {
      setSaving(false);
    }
  }

  async function createBuyingRequest(e: FormEvent) {
    e.preventDefault();
    setReqBusy(true);
    try {
      await apiRequest('/buying-requests', {
        method: 'POST',
        body: {
          crop_slug: reqCrop,
          qty: Number(reqQty),
          target_price: Number(reqPrice),
          district_id: districtId,
          notes: reqNotes,
        },
      });
      setReqNotes('');
      notify('Buying request published for farmers.');
      loadPublicSelf();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not publish buying request.', true);
    } finally {
      setReqBusy(false);
    }
  }

  const dist = DISTRICT_MAP[districtId] || DISTRICTS[0];

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={name}
                  className="h-20 w-20 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-slate-200 bg-emerald-50 text-[#14532D]">
                  <UserIcon className="h-9 w-9" />
                </div>
              )}
              <label className="absolute -bottom-2 -right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50">
                <Camera className="h-4 w-4" />
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{user.name}</h2>
                {user.verified && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> Verified {user.role === 'farmer' ? 'Farmer' : 'Buyer'}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                <MapPin className="mr-1 inline h-3.5 w-3.5 text-slate-400" />
                {village ? `${village}, ` : ''}
                {dist.name} ({dist.state})
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Trust Score <strong className="font-mono text-slate-900">{user.trust_score}/100</strong> ·{' '}
                <Star className="mb-0.5 inline h-3.5 w-3.5 fill-amber-400 text-amber-400" />{' '}
                <strong className="font-mono text-slate-900">{user.avg_rating}</strong> ({user.review_count} reviews) ·{' '}
                <strong className="font-mono text-slate-900">{user.completed_orders}</strong> completed{' '}
                {user.role === 'farmer' ? 'orders' : 'purchases'}
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-500 sm:text-right">
            <p>Mobile: +91 {user.phone}</p>
            <p className="mt-0.5">
              Public location: <strong>{showExact ? 'Exact coordinates' : 'Protected ~1.2km zone'}</strong>
            </p>
          </div>
        </div>
      </section>

      {/* Edit Profile Form */}
      <form onSubmit={saveProfile} className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            {translate(uiLang, 'profileTitle')}
          </h3>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[38px] rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
          >
            {saving ? 'Saving…' : translate(uiLang, 'saveChanges')}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">{translate(uiLang, 'fullName')}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Preferred Language (23 Languages)</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">{translate(uiLang, 'districtLabel')}</label>
            <DistrictSelect
              value={districtId}
              onChange={(dId) => {
                setDistrictId(dId);
                const d = DISTRICT_MAP[dId];
                if (d) {
                  setLat(d.lat);
                  setLng(d.lng);
                }
              }}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {user.role === 'farmer' ? 'Village / Taluk' : 'Business Area / Hub'}
            </label>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Location Coordinates</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={`${lat.toFixed(4)}, ${lng.toFixed(4)}`}
                className="min-h-[40px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-600"
              />
              <button
                type="button"
                onClick={detectGps}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LocateFixed className="h-3.5 w-3.5 text-[#14532D]" />
                GPS
              </button>
            </div>
          </div>

          {user.role === 'farmer' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Farm Size (Acres)</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={farmSize}
                  onChange={(e) => setFarmSize(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Irrigation Type</label>
                <input
                  type="text"
                  value={irrigation}
                  onChange={(e) => setIrrigation(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Farming Practice</label>
                <select
                  value={farmingType}
                  onChange={(e) => setFarmingType(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="Sustainable / GAP">Sustainable / GAP</option>
                  <option value="Certified Organic">Certified Organic</option>
                  <option value="Natural / ZBNF">Natural / ZBNF</option>
                  <option value="Polyhouse / Precision">Polyhouse / Precision</option>
                  <option value="Conventional">Conventional</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Buyer Category</label>
                <select
                  value={buyerType}
                  onChange={(e) => setBuyerType(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="Wholesaler">Wholesaler</option>
                  <option value="Retail Chain">Retail Chain</option>
                  <option value="Food Processor">Food Processor</option>
                  <option value="Exporter">Exporter</option>
                  <option value="HoReCa / Restaurant">HoReCa / Restaurant</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">GSTIN (Optional)</label>
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder="29ABCDE1234F1Z5"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 font-mono text-sm"
                />
              </div>
            </>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            {user.role === 'farmer' ? 'Farm Story & Quality Highlights' : 'Company Bio & Sourcing Standards'}
          </label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={
              user.role === 'farmer'
                ? 'Share harvest methods, sorting practices, or FPO membership (10+ chars earns 50 farmer points).'
                : 'Describe daily procurement volumes, packaging preferences, and payment track record.'
            }
            className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-sm"
          />
        </div>

        {/* Crops Grown / Buying Preferences multi-select */}
        <div>
          <p className="text-xs font-semibold text-slate-700">
            {user.role === 'farmer' ? 'Crops You Grow (up to 12)' : 'Preferred Crops to Source (up to 12)'}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CROPS.map((c) => {
              const list = user.role === 'farmer' ? cropsGrown : buyingPrefs;
              const setter = user.role === 'farmer' ? setCropsGrown : setBuyingPrefs;
              const selected = list.includes(c.slug);
              return (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => toggleCropSelection(c.slug, list, setter)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    selected
                      ? 'border-[#14532D] bg-[#14532D] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {getCropName(c.slug, uiLang)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Privacy Settings */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Shield className="h-4 w-4 text-[#14532D]" />
            Location & Contact Privacy Controls
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={!showExact}
                onChange={(e) => setShowExact(!e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#14532D]"
              />
              <span>
                <strong>Protect Exact Location (Recommended)</strong> — Show only an approximate ~1.2 km public zone on the Nearby Discovery map.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={showPhone}
                onChange={(e) => setShowPhone(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#14532D]"
              />
              <span>
                <strong>Display Mobile Publicly</strong> — Leave unchecked to mask your phone number until a deal is confirmed.
              </span>
            </label>
          </div>
        </div>
      </form>

      {/* Buyer Buying Requests Section OR Farmer Active Products */}
      {user.role === 'buyer' ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">My Active Buying Requests</h3>
          <form onSubmit={createBuyingRequest} className="grid gap-3 sm:grid-cols-12">
            <select
              value={reqCrop}
              onChange={(e) => setReqCrop(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm sm:col-span-3"
            >
              {CROPS.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {getCropName(c.slug, uiLang)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={50}
              value={reqQty}
              onChange={(e) => setReqQty(e.target.value)}
              placeholder="Qty (kg)"
              className="min-h-[40px] rounded-lg border border-slate-200 px-3 font-mono text-sm sm:col-span-2"
            />
            <input
              type="number"
              min={1}
              value={reqPrice}
              onChange={(e) => setReqPrice(e.target.value)}
              placeholder="Target ₹/kg"
              className="min-h-[40px] rounded-lg border border-slate-200 px-3 font-mono text-sm sm:col-span-2"
            />
            <input
              type="text"
              value={reqNotes}
              onChange={(e) => setReqNotes(e.target.value)}
              placeholder="Grade / packaging note"
              className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-sm sm:col-span-3"
            />
            <button
              type="submit"
              disabled={reqBusy}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-[#14532D] px-3 text-xs font-semibold text-white hover:bg-[#0F3F22] sm:col-span-2"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Post
            </button>
          </form>

          {buyingRequests.length > 0 && (
            <div className="divide-y divide-slate-100">
              {buyingRequests.map((br) => (
                <div key={br.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {getCropName(br.crop_slug, uiLang)} · {br.qty} kg · Target ₹{br.target_price}/kg
                    </p>
                    <p className="text-slate-500">{br.notes || 'Standard AgriShield grade'}</p>
                  </div>
                  <span className="font-semibold text-emerald-700">{br.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        myListings.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">
              {translate(uiLang, 'openLots')} ({myListings.length})
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {myListings.map((l) => (
                <div key={l.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3">
                  <CropPhoto cropSlug={l.crop_slug} lang={uiLang} showLabel={false} customUrl={l.photo_url} className="h-14 w-16 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {getCropName(l.crop_slug, uiLang)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {l.qty} kg · ₹{l.top_bid ?? l.reserve_price}/kg
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenListing(l.id)}
                      className="mt-1 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      {translate(uiLang, 'viewLiveBids')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )
      )}

      {/* Ratings & Reviews */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900">Ratings & Reviews ({reviews.length})</h3>
        {reviews.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No reviews received yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {reviews.map((r) => (
              <div key={r.id} className="py-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    {r.author_name} ({r.author_role})
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-current" /> {r.rating}/5
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{r.comment}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

interface PublicProfileModalProps {
  userId: number | null;
  currentUserId: number;
  lang: string;
  onClose: () => void;
  onOpenListing: (listingId: number) => void;
  notify: (msg: string, isError?: boolean) => void;
}

export function PublicProfileModal({
  userId,
  currentUserId,
  lang,
  onClose,
  onOpenListing,
  notify,
}: PublicProfileModalProps) {
  const [data, setData] = useState<{
    profile: UserProfile;
    reviews: ReviewItem[];
    listings: ListingItem[];
    buyingRequests: BuyingRequest[];
  } | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!userId) {
      setData(null);
      return;
    }
    apiRequest<{
      profile: UserProfile;
      reviews: ReviewItem[];
      listings: ListingItem[];
      buyingRequests: BuyingRequest[];
    }>(`/users/${userId}/public`)
      .then(setData)
      .catch(() => {
        notify('Unable to load user profile.', true);
        onClose();
      });
  }, [userId, notify, onClose]);

  if (!userId || !data) return null;

  const p = data.profile;
  const dist = DISTRICT_MAP[p.district_id];

  async function submitReview(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest(`/users/${p.id}/reviews`, {
        method: 'POST',
        body: { rating, comment },
      });
      setComment('');
      notify('Review submitted.');
      const refreshed = await apiRequest<{
        profile: UserProfile;
        reviews: ReviewItem[];
        listings: ListingItem[];
        buyingRequests: BuyingRequest[];
      }>(`/users/${p.id}/public`);
      setData(refreshed);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not post review.', true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {p.name} · {p.role === 'farmer' ? 'Farmer Profile' : 'Buyer Profile'}
            </h3>
            <p className="text-xs text-slate-500">
              {dist?.name || p.district_id} · Trust {p.trust_score}/100 · {p.avg_rating} ★ ({p.review_count})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="flex items-start gap-4">
            {p.photo_url ? (
              <img src={p.photo_url} alt={p.name} className="h-16 w-16 rounded-xl object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-emerald-50 text-[#14532D]">
                <UserIcon className="h-7 w-7" />
              </div>
            )}
            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-900">
                {p.verified ? 'Verified Account' : 'Standard Account'} · {p.completed_orders} completed orders
              </p>
              {p.role === 'farmer' ? (
                <p>
                  Farm: {p.farm_size_acres || 0} acres · {p.farming_type || 'GAP'} · {p.irrigation_type || 'Irrigated'}
                </p>
              ) : (
                <p>
                  Buyer Type: {p.buyer_type || 'Verified Buyer'} {p.gst_number ? `· GST ${p.gst_number}` : ''}
                </p>
              )}
              <p>Contact: {p.phone}</p>
              {p.bio && <p className="pt-1 text-slate-700">{p.bio}</p>}
            </div>
          </div>

          {data.listings.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Available Produce Lots</h4>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {data.listings.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenListing(l.id);
                    }}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-left hover:border-[#14532D]"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {getCropName(l.crop_slug, lang)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {l.qty} kg · Grade {l.grade}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#14532D] tabular-nums">
                      ₹{l.top_bid ?? l.reserve_price}/kg
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {data.buyingRequests.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Active Buying Requests</h4>
              <div className="mt-2 space-y-2">
                {data.buyingRequests.map((br) => (
                  <div key={br.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                    <p className="font-semibold text-slate-900">
                      {getCropName(br.crop_slug, lang)} · {br.qty} kg · Target ₹{br.target_price}/kg
                    </p>
                    {br.notes && <p className="mt-0.5 text-slate-500">{br.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Reviews ({data.reviews.length})
            </h4>
            <div className="mt-2 space-y-2">
              {data.reviews.map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-900">{r.author_name}</span>
                    <span className="font-mono font-bold text-amber-600">{r.rating} / 5 ★</span>
                  </div>
                  <p className="mt-1 text-slate-600">{r.comment}</p>
                </div>
              ))}
            </div>
          </div>

          {p.id !== currentUserId && (
            <form onSubmit={submitReview} className="rounded-xl border border-slate-200 p-4 space-y-3">
              <p className="text-xs font-bold text-slate-900">Write a Verified Review</p>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                      rating >= star
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-slate-200 text-slate-400'
                    }`}
                  >
                    {star} ★
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share quality, communication, or delivery experience…"
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[38px] rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
              >
                {submitting ? 'Submitting…' : 'Post Review'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
