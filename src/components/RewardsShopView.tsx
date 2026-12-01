import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Gift, ShoppingBag } from 'lucide-react';
import { apiRequest } from '../api';
import { translate } from '../data/i18n';
import type { ShopOrder, ShopProduct, UserProfile } from '../types';

interface RewardLedgerRow {
  id: number;
  event: string;
  pts: number;
  created_at: number;
}

interface RewardsShopViewProps {
  user: UserProfile;
  lang: string;
  onUserUpdated: (user: UserProfile) => void;
  notify: (msg: string, isError?: boolean) => void;
}

function getTier(pts: number): { name: string; next: number; nextLabel: string } {
  if (pts >= 2000) return { name: 'Vriksha (Platinum)', next: 2000, nextLabel: 'Top Tier Unlocked' };
  if (pts >= 800) return { name: 'Phal (Gold)', next: 2000, nextLabel: 'Vriksha at 2,000 pts' };
  if (pts >= 250) return { name: 'Ankur (Silver)', next: 800, nextLabel: 'Phal at 800 pts' };
  return { name: 'Beej (Starter)', next: 250, nextLabel: 'Ankur at 250 pts' };
}

export function RewardsShopView({ user, lang, onUserUpdated, notify }: RewardsShopViewProps) {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [ledger, setLedger] = useState<RewardLedgerRow[]>([]);
  const [pointsChoice, setPointsChoice] = useState<Record<number, number>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  async function loadShop() {
    try {
      const res = await apiRequest<{
        products: ShopProduct[];
        orders: ShopOrder[];
        ledger: RewardLedgerRow[];
      }>('/shop');
      setProducts(res.products);
      setOrders(res.orders);
      setLedger(res.ledger);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load rewards shop.', true);
    }
  }

  useEffect(() => {
    loadShop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function redeem(product: ShopProduct) {
    const maxPts = Math.min(user.points, Math.floor((product.price * 0.3) / 0.5));
    const ptsToUse = pointsChoice[product.id] ?? maxPts;
    setBusyId(product.id);
    try {
      const res = await apiRequest<{
        voucher_code: string;
        discount: number;
        paid_amount: number;
        user: UserProfile;
      }>('/shop/redeem', {
        method: 'POST',
        body: { product_id: product.id, points: ptsToUse },
      });
      onUserUpdated(res.user);
      notify(`Redeemed! Voucher ${res.voucher_code} generated (Saved ₹${res.discount}).`);
      loadShop();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Redemption failed.', true);
    } finally {
      setBusyId(null);
    }
  }

  const tier = getTier(user.points);
  const progressPct = Math.min(100, Math.round((user.points / Math.max(1, tier.next)) * 100));

  return (
    <div className="space-y-6">
      {/* Tier Progress Banner */}
      <section className="rounded-xl border border-emerald-200 bg-[#14532D] p-5 text-white">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-emerald-200">{translate(lang, 'rewardsTitle')}</p>
            <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold">
              <Award className="h-6 w-6 text-amber-300" />
              {tier.name}
            </h2>
            <p className="mt-1 text-xs text-emerald-100">
              1 Reward Point = ₹0.50 discount (up to 30% off sponsor-backed agri inputs &amp; tools)
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-emerald-200">{translate(lang, 'pointsLabel')}</p>
            <p className="font-mono text-3xl font-bold text-amber-300 tabular-nums">
              {user.points.toLocaleString('en-IN')} pts
            </p>
            <p className="text-xs text-emerald-200">{tier.nextLabel}</p>
          </div>
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${progressPct}%` }} />
        </div>
      </section>

      {/* Sponsor Equipment Catalog */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShoppingBag className="h-4 w-4 text-[#14532D]" />
            Sponsor-Subsidized Equipment & Input Store
          </h3>
          <span className="text-xs text-slate-500">Instant voucher code at checkout</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((prod) => {
            const maxPts = Math.min(user.points, Math.floor((prod.price * 0.3) / 0.5));
            const chosen = Math.min(maxPts, pointsChoice[prod.id] ?? maxPts);
            const discount = Math.round(chosen * 0.5);
            const finalPay = Math.max(0, prod.price - discount);

            return (
              <article key={prod.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-emerald-800">{prod.category}</p>
                    <h4 className="mt-0.5 text-sm font-bold text-slate-900">{prod.name}</h4>
                    <p className="mt-0.5 text-xs text-slate-500">Sponsor: {prod.sponsor}</p>
                  </div>
                  <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                    ₹{prod.mrp.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between border-y border-slate-100 py-2.5">
                  <div>
                    <p className="text-[11px] text-slate-500">Net Payable</p>
                    <p className="font-mono text-lg font-bold text-[#14532D] tabular-nums">
                      ₹{finalPay.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Points Savings</p>
                    <p className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                      -₹{discount.toLocaleString('en-IN')} ({chosen} pts)
                    </p>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>Use Reward Points</span>
                    <span className="font-mono tabular-nums">
                      {chosen} / {maxPts} pts max
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, maxPts)}
                    step={10}
                    value={chosen}
                    disabled={maxPts === 0}
                    onChange={(e) =>
                      setPointsChoice((prev) => ({ ...prev, [prod.id]: Number(e.target.value) }))
                    }
                    className="mt-1 w-full accent-[#14532D]"
                  />
                </div>

                <button
                  type="button"
                  disabled={busyId === prod.id}
                  onClick={() => redeem(prod)}
                  className="mt-auto min-h-[40px] w-full rounded-lg bg-[#14532D] px-3 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
                >
                  {busyId === prod.id ? 'Generating Voucher…' : 'Claim Discount Voucher'}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Redeemed Orders + Points Ledger */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Gift className="h-4 w-4 text-amber-600" />
            Redeemed Vouchers ({orders.length})
          </h3>
          {orders.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">No vouchers redeemed yet.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{o.product_name}</p>
                    <p className="text-slate-500">
                      Voucher <span className="font-mono font-bold text-[#14532D]">{o.voucher_code}</span> · Saved ₹
                      {o.discount}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {o.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-slate-900">Points Activity Ledger</h3>
          {ledger.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">Complete your profile or sell harvest lots to earn points.</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {ledger.map((row) => (
                <div key={row.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-medium text-slate-800">{row.event}</p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(row.created_at).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      row.pts >= 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {row.pts >= 0 ? `+${row.pts}` : row.pts} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
