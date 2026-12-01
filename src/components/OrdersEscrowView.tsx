import { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import { apiRequest } from '../api';
import { DISTRICT_MAP } from '../data/districts';
import { getCropName, translate } from '../data/i18n';
import type { InvoiceDocument, OrderItem, UserProfile } from '../types';
import { CropPhoto, QrPassportImage } from './CropPhoto';
import { InvoiceModal } from './InvoiceModal';

interface OrdersEscrowViewProps {
  user: UserProfile;
  lang: string;
  orders: OrderItem[];
  onRefresh: () => void;
  notify: (msg: string, isError?: boolean) => void;
}

const STEPS = [
  { key: 'FUNDS_HELD', label: 'Escrow Funded' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'INSPECTION_WINDOW', label: 'Inspection' },
  { key: 'FUNDS_RELEASED', label: 'Settled' },
] as const;

function stepIndex(state: OrderItem['state']): number {
  if (state === 'FUNDS_HELD') return 0;
  if (state === 'DISPATCHED') return 1;
  if (state === 'INSPECTION_WINDOW' || state === 'UNDER_REVIEW') return 2;
  return 3;
}

export function OrdersEscrowView({ user, lang, orders, onRefresh, notify }: OrdersEscrowViewProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [dispatchNotes, setDispatchNotes] = useState<Record<number, string>>({});
  const [claimOrder, setClaimOrder] = useState<OrderItem | null>(null);
  const [claimKind, setClaimKind] = useState<'PARTIAL_REFUND' | 'FULL_REFUND' | 'REPLACEMENT'>('PARTIAL_REFUND');
  const [claimPct, setClaimPct] = useState('30');
  const [claimReason, setClaimReason] = useState('');
  const [claimPhotos, setClaimPhotos] = useState('3');
  const [activeInvoice, setActiveInvoice] = useState<InvoiceDocument | null>(null);

  async function handleOpenInvoice(orderId: number) {
    setBusyId(orderId);
    try {
      const res = await apiRequest<{ invoice: InvoiceDocument }>(`/invoices/${orderId}`);
      setActiveInvoice(res.invoice);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load automated invoice.', true);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDispatch(orderId: number) {
    setBusyId(orderId);
    try {
      await apiRequest(`/orders/${orderId}/dispatch`, {
        method: 'POST',
        body: { note: dispatchNotes[orderId] || 'Sealed & dispatched with AgriShield QR Passport' },
      });
      notify('Order marked as dispatched.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not dispatch order.', true);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeliver(orderId: number) {
    setBusyId(orderId);
    try {
      const res = await apiRequest<{ inspection_hours: number }>(`/orders/${orderId}/deliver`, {
        method: 'POST',
      });
      notify(`Delivery confirmed. ${res.inspection_hours}-hour AgriShield inspection window is now active.`);
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not confirm delivery.', true);
    } finally {
      setBusyId(null);
    }
  }

  async function handleAcceptDelivery(orderId: number) {
    setBusyId(orderId);
    try {
      await apiRequest(`/orders/${orderId}/accept`, { method: 'POST' });
      notify('Quality accepted. Escrow payment released to the farmer!');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not release escrow.', true);
    } finally {
      setBusyId(null);
    }
  }

  async function submitClaim() {
    if (!claimOrder) return;
    setBusyId(claimOrder.id);
    try {
      const res = await apiRequest<{ evidence_score: number }>(`/orders/${claimOrder.id}/claim`, {
        method: 'POST',
        body: {
          kind: claimKind,
          pct: claimKind === 'FULL_REFUND' ? 100 : Number(claimPct) || 30,
          reason: claimReason.trim() || 'Produce quality mismatch upon delivery inspection',
          photos: Number(claimPhotos) || 2,
        },
      });
      notify(`AgriShield claim resolved (Evidence Score: ${res.evidence_score}/100). Refund credited to wallet.`);
      setClaimOrder(null);
      setClaimReason('');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not submit claim.', true);
    } finally {
      setBusyId(null);
    }
  }

  const heldTotal = orders
    .filter((o) => ['FUNDS_HELD', 'DISPATCHED', 'INSPECTION_WINDOW'].includes(o.state))
    .reduce((s, o) => s + o.amount, 0);
  const settledTotal = orders
    .filter((o) => o.state === 'FUNDS_RELEASED')
    .reduce((s, o) => s + o.amount, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">{translate(lang, 'ordersTitle')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">{orders.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Active Escrow Protected</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            ₹{heldTotal.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Released & Settled</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
            ₹{settledTotal.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-900">No escrow orders yet</h3>
          <p className="mt-1 text-sm text-slate-500">
            {user.role === 'farmer'
              ? 'When you accept a winning bid on your harvest lot, the escrow-protected order will appear here.'
              : 'When a farmer accepts your live bid, your escrow-protected order and inspection timeline will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const dist = DISTRICT_MAP[order.district_id];
            const idx = stepIndex(order.state);
            const isRefunded = order.state === 'RESOLVED_REFUND';

            return (
              <article key={order.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-4">
                    <CropPhoto cropSlug={order.crop_slug} lang={lang} showLabel={false} className="h-20 w-24 shrink-0 rounded-lg" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {getCropName(order.crop_slug, lang)} · {order.qty} kg
                        </h3>
                        <span className="font-mono text-xs text-slate-500">#{order.txn_id}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {user.role === 'farmer' ? `Buyer: ${order.buyer_name}` : `Farmer: ${order.farmer_name}`} ·{' '}
                        {dist ? `${dist.name}, ${dist.state}` : order.district_id} · ₹{order.unit_price}/kg
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold text-[#14532D] tabular-nums">
                        ₹{order.amount.toLocaleString('en-IN')}
                        <span className="ml-2 font-sans text-xs font-medium text-slate-500">
                          {order.payment_method}
                        </span>
                      </p>
                      {order.dispatch_note && (
                        <p className="mt-1.5 text-xs text-slate-600">
                          <Truck className="mr-1 inline h-3.5 w-3.5 text-slate-400" />
                          {order.dispatch_note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">AgriShield QR Passport</p>
                      <p className="font-mono text-[11px] text-slate-700">{order.passport_hash.slice(0, 14)}…</p>
                      <p className="mt-1 text-xs font-semibold text-slate-800">
                        {isRefunded ? 'Resolved via AgriShield Refund' : order.state.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <QrPassportImage
                      value={`AGRI-ESCROW|${order.txn_id}|${order.passport_hash}`}
                      size={74}
                    />
                  </div>
                </div>

                {/* 4-Stage Escrow Timeline */}
                <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-4">
                  {STEPS.map((st, sIdx) => {
                    const done = !isRefunded && idx >= sIdx;
                    return (
                      <div key={st.key} className="flex items-center gap-2">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            done
                              ? 'bg-[#14532D] text-white'
                              : isRefunded && sIdx === 3
                                ? 'bg-amber-600 text-white'
                                : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {sIdx + 1}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            done ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {isRefunded && sIdx === 3 ? 'Refund Settled' : st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Role-specific Escrow Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                  {user.role === 'farmer' && order.state === 'FUNDS_HELD' && (
                    <>
                      <input
                        type="text"
                        value={dispatchNotes[order.id] || ''}
                        onChange={(e) =>
                          setDispatchNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Vehicle / dispatch seal note (optional)"
                        className="min-h-[40px] flex-1 rounded-lg border border-slate-200 px-3 text-xs text-slate-800 sm:max-w-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleDispatch(order.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        Mark Dispatched
                      </button>
                    </>
                  )}

                  {user.role === 'buyer' && order.state === 'DISPATCHED' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleDeliver(order.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      Confirm Delivery & Start Inspection
                    </button>
                  )}

                  {user.role === 'buyer' && order.state === 'INSPECTION_WINDOW' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => setClaimOrder(order)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Raise AgriShield Claim
                      </button>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleAcceptDelivery(order.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept Quality & Release Escrow
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => void handleOpenInvoice(order.id)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-[#14532D] hover:text-[#14532D] disabled:opacity-50"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#14532D]" />
                    Auto Invoice (PDF / HTML)
                  </button>

                  {order.state === 'FUNDS_RELEASED' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Payment released · Full report in Payment History
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* AgriShield Claim Modal */}
      {claimOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">AgriShield Quality Claim</h3>
            <p className="mt-1 text-xs text-slate-500">
              Order #{claimOrder.txn_id} · Escrow ₹{claimOrder.amount.toLocaleString('en-IN')}
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Claim Resolution Type</label>
                <select
                  value={claimKind}
                  onChange={(e) =>
                    setClaimKind(e.target.value as 'PARTIAL_REFUND' | 'FULL_REFUND' | 'REPLACEMENT')
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                >
                  <option value="PARTIAL_REFUND">Partial Refund</option>
                  <option value="FULL_REFUND">Full Refund (100%)</option>
                  <option value="REPLACEMENT">Replacement / Partial Credit</option>
                </select>
              </div>

              {claimKind !== 'FULL_REFUND' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Refund Percentage (10–80%)</label>
                  <input
                    type="number"
                    min={10}
                    max={80}
                    value={claimPct}
                    onChange={(e) => setClaimPct(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 font-mono text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">Evidence Photos Attached</label>
                <input
                  type="number"
                  min={2}
                  max={6}
                  value={claimPhotos}
                  onChange={(e) => setClaimPhotos(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Inspection Note</label>
                <textarea
                  rows={3}
                  value={claimReason}
                  onChange={(e) => setClaimReason(e.target.value)}
                  placeholder="Describe weight variance, bruising, or moisture mismatch…"
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClaimOrder(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === claimOrder.id}
                onClick={submitClaim}
                className="min-h-[40px] rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Submit AgriShield Claim
              </button>
            </div>
          </div>
        </div>
      )}

      <InvoiceModal invoice={activeInvoice} onClose={() => setActiveInvoice(null)} />
    </div>
  );
}
