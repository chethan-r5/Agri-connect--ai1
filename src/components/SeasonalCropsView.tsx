import { useMemo, useState } from 'react';
import { Calendar, Heart, MapPin, Search, Sprout } from 'lucide-react';
import { CROPS, type CropInfo } from '../data/crops';
import { DISTRICT_MAP, INDIAN_STATES } from '../data/districts';
import { getCropName, translate } from '../data/i18n';
import type { ListingItem, UserProfile } from '../types';
import { CropPhoto } from './CropPhoto';
import { DistrictSelect } from './DistrictSelect';

interface SeasonalCropsViewProps {
  user: UserProfile;
  lang: string;
  listings: ListingItem[];
  wishlistIds: Set<number>;
  onToggleWishlist: (listingId: number) => void;
  onBidNow: (listingId: number) => void;
  onSellCrop: () => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SEASON_TAGS: Array<'All' | CropInfo['seasonTag']> = [
  'All',
  'Kharif',
  'Rabi',
  'Zaid',
  'Summer',
  'Year-round',
  'Perennial',
];

export function SeasonalCropsView({
  user,
  lang,
  listings,
  wishlistIds,
  onToggleWishlist,
  onBidNow,
  onSellCrop,
}: SeasonalCropsViewProps) {
  const currentMonth = new Date().getMonth() + 1;
  const nextMonth1 = (currentMonth % 12) + 1;
  const nextMonth2 = ((currentMonth + 1) % 12) + 1;

  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [seasonFilter, setSeasonFilter] = useState<'All' | CropInfo['seasonTag']>('All');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [search, setSearch] = useState('');
  const [availabilityMode, setAvailabilityMode] = useState<'all' | 'harvest' | 'upcoming'>('all');

  const openLotsByCrop = useMemo(() => {
    const map = new Map<string, ListingItem[]>();
    for (const l of listings) {
      if (l.status !== 'OPEN') continue;
      const arr = map.get(l.crop_slug) || [];
      arr.push(l);
      map.set(l.crop_slug, arr);
    }
    return map;
  }, [listings]);

  const filteredCrops = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CROPS.filter((crop) => {
      const inSelectedHarvest = crop.harvestMonths.includes(selectedMonth);
      const isUpcoming =
        !inSelectedHarvest &&
        (crop.harvestMonths.includes(nextMonth1) || crop.harvestMonths.includes(nextMonth2));

      if (availabilityMode === 'harvest' && !inSelectedHarvest) return false;
      if (availabilityMode === 'upcoming' && !isUpcoming) return false;
      if (seasonFilter !== 'All' && crop.seasonTag !== seasonFilter) return false;
      if (categoryFilter && crop.category !== categoryFilter) return false;
      if (districtFilter && !crop.topDistricts.includes(districtFilter)) return false;
      if (stateFilter) {
        const hasState = crop.topDistricts.some((d) => DISTRICT_MAP[d]?.state === stateFilter);
        const hasOpenInState = (openLotsByCrop.get(crop.slug) || []).some(
          (l) => DISTRICT_MAP[l.district_id]?.state === stateFilter
        );
        if (!hasState && !hasOpenInState) return false;
      }
      if (q) {
        const distNames = crop.topDistricts
          .map((d) => `${DISTRICT_MAP[d]?.name || d} ${DISTRICT_MAP[d]?.state || ''}`)
          .join(' ');
        const localized = getCropName(crop.slug, lang);
        const hay = `${crop.name} ${localized} ${crop.localHint} ${crop.category} ${crop.season} ${distNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedMonth, nextMonth1, nextMonth2, availabilityMode, seasonFilter, categoryFilter, stateFilter, districtFilter, search, openLotsByCrop, lang]);

  const harvestNowCount = CROPS.filter((c) => c.harvestMonths.includes(selectedMonth)).length;
  const upcomingCount = CROPS.filter(
    (c) => !c.harvestMonths.includes(selectedMonth) && (c.harvestMonths.includes(nextMonth1) || c.harvestMonths.includes(nextMonth2))
  ).length;

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Selected Harvest Month</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {MONTHS[selectedMonth - 1]} · <span className="font-mono text-[#14532D] tabular-nums">{harvestNowCount}</span> crops
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Peak arrival & fresh mandi supply</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Upcoming Harvests (Next 60 Days)</p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">{upcomingCount} crops</p>
          <p className="mt-0.5 text-xs text-slate-500">Pre-book sourcing or plan listings</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Active Live Auction Lots</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {listings.filter((l) => l.status === 'OPEN').length} lots
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Ready for direct bidding across all Indian states</p>
        </div>
      </div>

      {/* 12-Month Harvest Calendar Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#14532D]" />
            <h2 className="text-sm font-bold text-slate-900">{translate(lang, 'seasonalTitle')}</h2>
          </div>
          <p className="text-xs text-slate-500">
            Current month: <strong className="text-slate-800">{MONTHS[currentMonth - 1]}</strong> · Click any month to inspect regional harvest windows
          </p>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
          {MONTHS.map((m, idx) => {
            const monthNum = idx + 1;
            const count = CROPS.filter((c) => c.harvestMonths.includes(monthNum)).length;
            const active = selectedMonth === monthNum;
            const isNow = currentMonth === monthNum;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMonth(monthNum)}
                className={`flex flex-col items-center rounded-lg border px-2 py-2 text-center transition ${
                  active
                    ? 'border-[#14532D] bg-[#14532D] text-white'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                <span className="text-xs font-semibold">
                  {m}
                  {isNow && !active ? ' *' : ''}
                </span>
                <span className={`mt-0.5 font-mono text-[11px] tabular-nums ${active ? 'text-emerald-200' : 'text-slate-500'}`}>
                  {count} crops
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={translate(lang, 'searchCrops')}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <select
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value as 'All' | CropInfo['seasonTag'])}
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 md:col-span-2"
          >
            {SEASON_TAGS.map((tag) => (
              <option key={tag} value={tag}>
                {tag === 'All' ? 'All Seasons' : tag}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 md:col-span-2"
          >
            <option value="">{translate(lang, 'allCategories')}</option>
            <option value="vegetable">Vegetables</option>
            <option value="fruit">Fruits</option>
            <option value="cereal">Cereals</option>
            <option value="millet">Millets</option>
            <option value="pulse">Pulses</option>
            <option value="oilseed">Oilseeds</option>
            <option value="spice">Spices</option>
            <option value="plantation">Plantation</option>
            <option value="fibre">Fibre</option>
            <option value="cash crop">Cash Crop</option>
          </select>

          <select
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setDistrictFilter('');
            }}
            aria-label="Filter by Indian state"
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 md:col-span-2"
          >
            <option value="">{translate(lang, 'allStates')}</option>
            {INDIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <DistrictSelect
            value={districtFilter}
            onChange={setDistrictFilter}
            stateFilter={stateFilter}
            includeAllOption
            allLabel={translate(lang, 'allDistricts')}
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 md:col-span-2"
          />

          <select
            value={availabilityMode}
            onChange={(e) => setAvailabilityMode(e.target.value as 'all' | 'harvest' | 'upcoming')}
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 md:col-span-1"
          >
            <option value="all">All</option>
            <option value="harvest">{MONTHS[selectedMonth - 1]}</option>
            <option value="upcoming">Soon</option>
          </select>
        </div>
      </div>

      {/* Seasonal Crop Grid */}
      {filteredCrops.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">No crops match these seasonal filters.</p>
          <button
            type="button"
            onClick={() => {
              setSeasonFilter('All');
              setCategoryFilter('');
              setStateFilter('');
              setDistrictFilter('');
              setSearch('');
              setAvailabilityMode('all');
            }}
            className="mt-3 text-xs font-semibold text-[#14532D] hover:underline"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCrops.map((crop) => {
            const inHarvest = crop.harvestMonths.includes(selectedMonth);
            const isUpcoming =
              !inHarvest && (crop.harvestMonths.includes(nextMonth1) || crop.harvestMonths.includes(nextMonth2));
            const matchingLots = openLotsByCrop.get(crop.slug) || [];
            const primaryLot = matchingLots[0] || null;
            const saved = primaryLot ? wishlistIds.has(primaryLot.id) : false;

            return (
              <article key={crop.slug} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="relative">
                  <CropPhoto cropSlug={crop.slug} lang={lang} className="h-40 w-full" />
                  {user.role === 'buyer' && primaryLot && (
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(primaryLot.id)}
                      aria-label={saved ? translate(lang, 'savedWishlist') : translate(lang, 'addToWishlist')}
                      className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border shadow-sm transition ${
                        saved
                          ? 'border-rose-200 bg-rose-50 text-rose-600'
                          : 'border-white/70 bg-white/90 text-slate-700 hover:text-rose-600'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                    </button>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{getCropName(crop.slug, lang)}</h3>
                      <p className="text-xs text-slate-500">{crop.season}</p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        inHarvest ? 'text-emerald-700' : isUpcoming ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {inHarvest ? 'In Harvest' : isUpcoming ? 'Upcoming' : 'Off-Peak'}
                    </span>
                  </div>

                  {/* Estimated Mandi Price */}
                  <div className="mt-3 flex items-baseline justify-between border-y border-slate-100 py-2.5">
                    <div>
                      <p className="text-[11px] text-slate-500">Est. Mandi Modal</p>
                      <p className="font-mono text-lg font-bold text-[#14532D] tabular-nums">₹{crop.modal}/kg</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">Seasonal Range</p>
                      <p className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                        ₹{crop.priceLow} – ₹{crop.priceHigh}/kg
                      </p>
                    </div>
                  </div>

                  {/* Mini 12-month harvest timeline bar */}
                  <div className="mt-3">
                    <p className="mb-1 text-[11px] font-medium text-slate-500">Harvest Window (Jan–Dec)</p>
                    <div className="grid grid-cols-12 gap-1">
                      {MONTHS.map((m, i) => {
                        const mNum = i + 1;
                        const active = crop.harvestMonths.includes(mNum);
                        const sowing = crop.sowingMonths.includes(mNum);
                        return (
                          <div
                            key={m}
                            title={`${m}: ${active ? 'Harvest' : sowing ? 'Sowing' : 'Growing / Off'}`}
                            className={`h-2 rounded-xs ${
                              active
                                ? mNum === selectedMonth
                                  ? 'bg-[#14532D]'
                                  : 'bg-emerald-500/80'
                                : sowing
                                  ? 'bg-amber-300'
                                  : 'bg-slate-100'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span>Jan</span>
                      <span>Green: Harvest · Amber: Sowing</span>
                      <span>Dec</span>
                    </div>
                  </div>

                  {/* Key regions & agronomy note */}
                  <p className="mt-3 flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {crop.topDistricts.map((d) => DISTRICT_MAP[d]?.name || d).join(', ')}
                    </span>
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{crop.note}</p>

                  {/* Action footer */}
                  <div className="mt-auto pt-4">
                    {primaryLot ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-emerald-800">
                          {matchingLots.length} live {matchingLots.length === 1 ? 'lot' : 'lots'} open (₹
                          {primaryLot.top_bid ?? primaryLot.reserve_price}/kg)
                        </span>
                        <button
                          type="button"
                          onClick={() => onBidNow(primaryLot.id)}
                          className="min-h-[38px] shrink-0 whitespace-nowrap rounded-lg bg-[#14532D] px-3.5 text-xs font-semibold text-white hover:bg-[#0F3F22]"
                        >
                          {user.role === 'buyer' ? translate(lang, 'bidNow') : translate(lang, 'viewLiveBids')}
                        </button>
                      </div>
                    ) : user.role === 'farmer' ? (
                      <button
                        type="button"
                        onClick={onSellCrop}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-semibold text-[#14532D] hover:bg-emerald-100/70"
                      >
                        <Sprout className="h-3.5 w-3.5" />
                        {translate(lang, 'navSell')}: {getCropName(crop.slug, lang)}
                      </button>
                    ) : (
                      <p className="text-xs text-slate-400">No open auction lots today · Check upcoming harvest window</p>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
