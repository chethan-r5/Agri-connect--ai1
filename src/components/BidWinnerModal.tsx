import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Award, CheckCircle2, FileText, Loader2, Volume2, X } from 'lucide-react';
import type { BidWinEvent, InvoiceDocument } from '../types';
import { getCropName, translate } from '../data/i18n';
import { playBidWinFanfare, speakInLanguage } from '../utils/sound';
import { apiRequest } from '../api';
import { InvoiceModal } from './InvoiceModal';

interface BidWinnerModalProps {
  event: BidWinEvent | null;
  lang: string;
  currentUserId: number;
  spokenMessage: string;
  onClose: () => void;
  onViewOrders: () => void;
}

export function BidWinnerModal({
  event,
  lang,
  currentUserId,
  spokenMessage,
  onClose,
  onViewOrders,
}: BidWinnerModalProps) {
  const [invoice, setInvoice] = useState<InvoiceDocument | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState('');

  const canViewInvoice = Boolean(
    event && event.orderId && (event.winnerBuyerId === currentUserId || event.farmerId === currentUserId),
  );

  async function handleOpenInvoice() {
    if (!event?.orderId) return;
    setLoadingInvoice(true);
    setInvoiceError('');
    try {
      const data = await apiRequest<{ invoice: InvoiceDocument }>(`/invoices/${event.orderId}`);
      setInvoice(data.invoice);
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Unable to generate invoice');
    } finally {
      setLoadingInvoice(false);
    }
  }

  return (
    <>
      <AnimatePresence>
        {event && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bid-winner-heading"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-2xl"
            >
              <div className="bg-[#14532D] px-6 py-6 text-white">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close winner notification"
                  className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="flex items-center gap-3.5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-[#14532D]">
                    <Award className="h-8 w-8" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-emerald-200">
                      {event.winnerBuyerId === currentUserId
                        ? 'You Won the Live Auction'
                        : event.farmerId === currentUserId
                          ? 'Your Harvest Lot Is Sold'
                          : 'Live Auction Closed'}
                    </p>
                    <h2 id="bid-winner-heading" className="mt-0.5 text-xl font-bold tracking-tight">
                      {translate(lang, 'bidWinnerTitle')}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="p-6">
                <div className="grid grid-cols-2 gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <p className="text-xs text-slate-500">Winning Buyer</p>
                    <p className="mt-0.5 text-base font-semibold text-slate-900">{event.winnerBuyerName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Produce Lot</p>
                    <p className="mt-0.5 text-base font-semibold text-slate-900">
                      {getCropName(event.cropSlug, lang)} · {event.qty} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Winning Rate</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-[#14532D] tabular-nums">
                      ₹{event.unitPrice.toLocaleString('en-IN')}/kg
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Escrow Secured Total</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      ₹{event.totalAmount.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5 font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Ref {event.txnId} · {event.districtName}
                  </span>
                  {event.pointsAwarded > 0 && (
                    <span className="font-medium text-amber-700">+{event.pointsAwarded} Farmer Reward Points</span>
                  )}
                </div>

                {canViewInvoice && (
                  <p className="mt-2 text-xs text-slate-500">
                    Automated HSN direct-sale invoice generated and linked to your Order &amp; Payment History.
                  </p>
                )}

                {invoiceError && (
                  <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                    {invoiceError}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playBidWinFanfare();
                        speakInLanguage(spokenMessage, lang);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Volume2 className="h-4 w-4 text-[#14532D]" />
                      Replay Voice
                    </button>
                    {canViewInvoice && (
                      <button
                        type="button"
                        onClick={handleOpenInvoice}
                        disabled={loadingInvoice}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#14532D] transition hover:bg-emerald-100 disabled:opacity-60"
                      >
                        {loadingInvoice ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileText className="h-4 w-4" />
                        )}
                        Auto Invoice
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[40px] rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onViewOrders();
                      }}
                      className="min-h-[40px] rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0F3F22]"
                    >
                      View Escrow Order
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <InvoiceModal invoice={invoice} onClose={() => setInvoice(null)} />
    </>
  );
}
