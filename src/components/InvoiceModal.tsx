import { Download, FileText, Printer, ShieldCheck, X } from 'lucide-react';
import type { InvoiceDocument } from '../types';
import { amountInIndianWords, downloadInvoiceHtml, printInvoice } from '../utils/invoices';

interface InvoiceModalProps {
  invoice: InvoiceDocument | null;
  onClose: () => void;
}

export function InvoiceModal({ invoice, onClose }: InvoiceModalProps) {
  if (!invoice) return null;

  const issuedStr = new Date(invoice.issued_at).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-invoice-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#14532D] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-amber-300" />
            <div>
              <h2 id="auto-invoice-title" className="text-sm font-bold leading-tight">
                Automated Invoice · {invoice.invoice_number}
              </h2>
              <p className="text-[11px] text-emerald-200">
                Issued {issuedStr} · Ref {invoice.txn_id}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => printInvoice(invoice)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-xs font-bold text-[#14532D] hover:bg-amber-300"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={() => downloadInvoiceHtml(invoice)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Invoice Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#14532D]">
                Seller (Verified Farmer · 0% Fee)
              </p>
              <p className="mt-1 font-bold text-slate-900">{invoice.seller.name}</p>
              <p className="text-xs text-slate-600">
                {invoice.seller.village ? `${invoice.seller.village}, ` : ''}
                {invoice.seller.district}, {invoice.seller.state}
              </p>
              <p className="mt-1 font-mono text-xs text-slate-500">{invoice.seller.phone}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#14532D]">
                Buyer (Billed To)
              </p>
              <p className="mt-1 font-bold text-slate-900">{invoice.buyer.name}</p>
              <p className="text-xs text-slate-600">
                {invoice.buyer.buyer_type} · {invoice.buyer.district}, {invoice.buyer.state}
              </p>
              {invoice.buyer.gst_number && (
                <p className="mt-1 font-mono text-xs text-slate-700">GSTIN: {invoice.buyer.gst_number}</p>
              )}
              <p className="mt-0.5 text-xs text-slate-500">Payment: {invoice.payment_method}</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600">
                  <th className="px-3.5 py-2.5 font-semibold">Produce Item</th>
                  <th className="px-3.5 py-2.5 font-semibold">HSN</th>
                  <th className="px-3.5 py-2.5 font-semibold">Grade</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Qty</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Rate</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-3.5 py-3">
                    <p className="font-bold text-slate-900">{invoice.item.crop_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {invoice.item.variety} · Harvest {invoice.item.harvest_date}
                    </p>
                  </td>
                  <td className="px-3.5 py-3 font-mono text-slate-700">{invoice.item.hsn_code}</td>
                  <td className="px-3.5 py-3 font-semibold text-slate-700">Grade {invoice.item.grade}</td>
                  <td className="px-3.5 py-3 text-right font-mono tabular-nums">
                    {invoice.item.qty.toLocaleString('en-IN')} {invoice.item.unit}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono tabular-nums">
                    ₹{invoice.item.unit_price.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                    ₹{invoice.item.subtotal.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="ml-auto max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Produce Subtotal</span>
              <span className="font-mono tabular-nums">₹{invoice.item.subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Farmer Commission (0%)</span>
              <span className="font-mono tabular-nums">₹0</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>GST ({invoice.item.gst_pct}% Agri Exempt)</span>
              <span className="font-mono tabular-nums">₹{invoice.item.gst_amount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-[#14532D]">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">₹{invoice.item.total_amount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-950">
            <p>
              <strong>In Words:</strong> {amountInIndianWords(invoice.item.total_amount)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-800">{invoice.item.gst_note}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] text-slate-600">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-[#14532D]" />
              Tamper-Evident AgriShield Verification
            </div>
            <p className="mt-1 break-all font-mono">Passport: {invoice.passport_hash}</p>
            <p className="mt-0.5 break-all font-mono">Ledger SHA-256: {invoice.ledger_hash}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
