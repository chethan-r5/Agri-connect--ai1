import { Bell, HeartOff, MapPin, TrendingDown, TrendingUp } from 'lucide-react';
import { DISTRICT_MAP } from '../data/districts';
import { getCropName, translate } from '../data/i18n';
import type { WishlistItem } from '../types';
import { CropPhoto } from './CropPhoto';

interface WishlistViewProps {
  lang: string;
  items: WishlistItem[];
  onRemove: (listingId: number) => void;
  onBidNow: (listingId: number) => void;
  onInspectFarmer: (farmerId: number) => void;
  onExploreMarket: () => void;
}

export function WishlistView({
  lang,
  items,
  onRemove,
  onBidNow,
  onInspectFarmer,
  onExploreMarket,
}: WishlistViewProps) {
  const priceAlerts = items.filter((i) => i.price_changed || i.listing.status !== 'OPEN');

  return (
    <div className="space-y-6">
      {priceAlerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <Bell className="h-4 w-4" />
            Wishlist Price & Availability Alerts ({priceAlerts.length})
          </div>
          <ul className="mt-2 space-y-1 text-xs text-amber-900/90">
            {priceAlerts.map((item) => {
              const name = getCropName(item.listing.crop_slug, lang);
              if (item.listing.status !== 'OPEN') {
                return (
                  <li key={item.id}>
                    <strong>{name}</strong> by {item.listing.farmer_name} is now <strong>{item.listing.status}</strong>.
                  </li>
                );
              }
              return (
                <li key={item.id}>
                  <strong>{name}</strong> moved{' '}
                  {item.price_delta > 0 ? `up by +₹${item.price_delta}/kg` : `down by ₹${Math.abs(item.price_delta)}/kg`}{' '}
                  since you saved it at ₹{item.saved_price}/kg.
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <h3 className="text-base font-bold text-slate-900">Your Wishlist is empty</h3>
          <p className="mt-1 text-sm text-slate-500">
            Tap the heart icon on any Marketplace or Seasonal crop lot to track live bids and price alerts permanently.
          </p>
          <button
            type="button"
            onClick={onExploreMarket}
            className="mt-5 min-h-[42px] rounded-lg bg-[#14532D] px-5 text-sm font-semibold text-white hover:bg-[#0F3F22]"
          >
            {translate(lang, 'navMarket')}
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const l = item.listing;
            const dist = DISTRICT_MAP[l.district_id];
            const currentRate = l.top_bid ?? l.reserve_price;

            return (
              <article key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <CropPhoto cropSlug={l.crop_slug} lang={lang} customUrl={l.photo_url} className="h-40 w-full" />
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{getCropName(l.crop_slug, lang)}</h3>
                      <p className="text-xs text-slate-500">
                        {l.variety} · {l.qty} kg · Grade {l.grade}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        l.status === 'OPEN' ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {l.status === 'OPEN' ? 'Available' : l.status}
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between border-y border-slate-100 py-2.5">
                    <div>
                      <p className="text-[11px] text-slate-500">Current Rate</p>
                      <p className="font-mono text-lg font-bold text-[#14532D] tabular-nums">₹{currentRate}/kg</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">Saved At</p>
                      <p className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 tabular-nums">
                        ₹{item.saved_price}/kg
                        {item.price_changed &&
                          (item.price_delta > 0 ? (
                            <TrendingUp className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <TrendingDown className="h-3.5 w-3.5 text-emerald-600" />
                          ))}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => onInspectFarmer(l.farmer_id)}
                      className="font-medium text-slate-800 hover:text-[#14532D] hover:underline"
                    >
                      {l.farmer_name} (Trust {l.farmer_trust})
                    </button>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <MapPin className="h-3 w-3" />
                      {dist ? `${dist.name}, ${dist.state}` : l.district_id}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={l.status !== 'OPEN'}
                      onClick={() => onBidNow(l.id)}
                      className="min-h-[40px] flex-1 rounded-lg bg-[#14532D] px-3 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-45"
                    >
                      {l.status === 'OPEN' ? translate(lang, 'bidNow') : 'Lot Closed'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(l.id)}
                      aria-label="Remove from wishlist"
                      className="flex min-h-[40px] w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <HeartOff className="h-4 w-4" />
                    </button>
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
