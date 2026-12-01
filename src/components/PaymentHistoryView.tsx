import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  PlusCircle,
  Printer,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import { translate } from '../data/i18n';
import type { InvoiceDocument, PaymentRecord, TransactionReport, UserProfile } from '../types';
import {
  downloadSimplePaymentReceipt,
  downloadTransactionReportCsv,
  downloadTransactionReportHtml,
  printTransactionReport,
} from '../utils/invoices';
import { InvoiceModal } from './InvoiceModal';

interface PaymentHistoryViewProps {
  user: UserProfile;
  lang: string;
  onUserUpdated: (user: UserProfile) => void;
  notify: (msg: string, isError?: boolean) => void;
}

interface PaymentSummary {
  totalReceived?: number;
  pendingEscrow?: number;
  totalEarnings?: number;
  totalSpent?: number;
  totalRefunds?: number;
  totalTopups?: number;
  totalTransactions: number;
}

function formatDateInput(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function PaymentHistoryView({ user, lang, onUserUpdated, notify }: PaymentHistoryViewProps) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [summary, setSummary] = useState<PaymentSummary>({ totalTransactions: 0 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [periodPreset, setPeriodPreset] = useState<'all' | '7d' | '30d' | '90d' | 'fy'>('all');

  // Buyer wallet top-up
  const [topupAmount, setTopupAmount] = useState('25000');
  const [topupMethod, setTopupMethod] = useState('UPI Instant');
  const [topupBusy, setTopupBusy] = useState(false);

  // Automated Invoice & Transaction Report state
  const [activeInvoice, setActiveInvoice] = useState<InvoiceDocument | null>(null);
  const [loadingInvoiceId, setLoadingInvoiceId] = useState<number | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [previewReport, setPreviewReport] = useState<TransactionReport | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (status !== 'ALL') params.set('status', status);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const res = await apiRequest<{ payments: PaymentRecord[]; summary: PaymentSummary }>(
        `/payments?${params.toString()}`
      );
      setPayments(res.payments);
      setSummary(res.summary);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load payment history.', true);
    } finally {
      setLoading(false);
    }
  }, [search, status, fromDate, toDate, notify]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  function applyPeriodPreset(preset: 'all' | '7d' | '30d' | '90d' | 'fy') {
    setPeriodPreset(preset);
    const today = new Date();
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
      return;
    }
    setToDate(formatDateInput(today));
    if (preset === 'fy') {
      const fyStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      setFromDate(`${fyStartYear}-04-01`);
      return;
    }
    const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
    const start = new Date(today.getTime() - days * 86400 * 1000);
    setFromDate(formatDateInput(start));
  }

  async function fetchCurrentReport(): Promise<TransactionReport | null> {
    setReportBusy(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (status !== 'ALL') params.set('status', status);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const res = await apiRequest<{ report: TransactionReport }>(
        `/reports/transactions?${params.toString()}`
      );
      return res.report;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not generate transaction report.', true);
      return null;
    } finally {
      setReportBusy(false);
    }
  }

  async function handleGenerateReport(action: 'preview' | 'csv' | 'html' | 'print') {
    const report = await fetchCurrentReport();
    if (!report) return;
    if (action === 'preview') {
      setPreviewReport(report);
    } else if (action === 'csv') {
      downloadTransactionReportCsv(report);
      notify(`Exported ${report.payments.length} transactions to CSV (${report.report_id}).`);
    } else if (action === 'html') {
      downloadTransactionReportHtml(report);
      notify(`Downloaded Transaction Statement (${report.report_id}).`);
    } else if (action === 'print') {
      printTransactionReport(report);
    }
  }

  async function handleOpenOrderInvoice(orderId: number) {
    setLoadingInvoiceId(orderId);
    try {
      const res = await apiRequest<{ invoice: InvoiceDocument }>(`/invoices/${orderId}`);
      setActiveInvoice(res.invoice);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not generate invoice.', true);
    } finally {
      setLoadingInvoiceId(null);
    }
  }

  async function handleTopup(e: FormEvent) {
    e.preventDefault();
    setTopupBusy(true);
    try {
      const res = await apiRequest<{ txn_id: string; user: UserProfile }>('/wallet/topup', {
        method: 'POST',
        body: { amount: Number(topupAmount), payment_method: topupMethod },
      });
      onUserUpdated(res.user);
      notify(`Added ₹${Number(topupAmount).toLocaleString('en-IN')} to your prepaid bidding wallet (${res.txn_id}).`);
      loadPayments();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Wallet top-up failed.', true);
    } finally {
      setTopupBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Role-specific KPI Summary */}
      {user.role === 'farmer' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Total Earnings</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              ₹{(summary.totalEarnings || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Received Payments</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              ₹{(summary.totalReceived || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Pending Escrow</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              ₹{(summary.pendingEscrow || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Recorded Transactions</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {summary.totalTransactions}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{translate(lang, 'walletLabel')}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              ₹{user.available.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Held in Live Bids / Escrow</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              ₹{user.held.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Total Spent on Produce</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              ₹{(summary.totalSpent || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Refunds Credited</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              ₹{(summary.totalRefunds || 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      )}

      {/* Automated Invoice & Transaction Report Generation Center */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#14532D]" />
              <h2 className="text-sm font-bold text-slate-900">
                Automated Invoice &amp; Transaction Report Generation
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Every accepted bid automatically generates an HSN-coded, 0%-commission agricultural direct-sale invoice.
              Generate instant period statements with crop-wise totals, monthly cashflow, and SHA-256 ledger verification
              for accounting, Tally/Excel, or KCC bank records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reportBusy}
              onClick={() => void handleGenerateReport('preview')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0F3F22] disabled:opacity-55"
            >
              {reportBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5 text-amber-300" />}
              Preview Report
            </button>
            <button
              type="button"
              disabled={reportBusy}
              onClick={() => void handleGenerateReport('print')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-55"
            >
              <Printer className="h-3.5 w-3.5 text-[#14532D]" />
              Print / Save PDF
            </button>
            <button
              type="button"
              disabled={reportBusy}
              onClick={() => void handleGenerateReport('csv')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-55"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              Export CSV
            </button>
            <button
              type="button"
              disabled={reportBusy}
              onClick={() => void handleGenerateReport('html')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-55"
            >
              <Download className="h-3.5 w-3.5 text-slate-700" />
              Download Report
            </button>
          </div>
        </div>

        {/* Quick Period Selector */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Report Period:</span>
          {(
            [
              { id: 'all', label: 'All Time' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: '90d', label: 'Last 90 Days' },
              { id: 'fy', label: 'Current FY (Apr–Mar)' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPeriodPreset(p.id)}
              className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium transition ${
                periodPreset === p.id
                  ? 'bg-[#14532D] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </section>

      {/* Buyer Prepaid Wallet Funding Panel */}
      {user.role === 'buyer' && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[#14532D]" />
                <h2 className="text-sm font-bold text-slate-900">Prepaid Bidding &amp; Escrow Wallet</h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Add funds before placing live bids. Held funds return automatically if outbid, and every top-up generates an official receipt.
              </p>
            </div>
            <form onSubmit={handleTopup} className="flex flex-wrap items-center gap-2.5">
              <input
                type="number"
                min={500}
                max={500000}
                step={500}
                value={topupAmount}
                onChange={(e) => setTopupAmount(e.target.value)}
                aria-label="Top-up amount in rupees"
                className="min-h-[42px] w-36 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-semibold text-slate-900"
              />
              <select
                value={topupMethod}
                onChange={(e) => setTopupMethod(e.target.value)}
                aria-label="Payment method"
                className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
              >
                <option value="UPI Instant">UPI Instant</option>
                <option value="NEFT / RTGS">NEFT / RTGS</option>
                <option value="NetBanking">NetBanking</option>
                <option value="Corporate Debit Card">Corporate Debit Card</option>
              </select>
              <button
                type="submit"
                disabled={topupBusy}
                className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
              >
                <PlusCircle className="h-4 w-4" />
                {topupBusy ? 'Adding…' : 'Add Funds'}
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Search & Date Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Transaction ID, crop, or counterparty…"
              className="min-h-[40px] w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 md:col-span-2"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="PENDING">Pending</option>
            <option value="HELD">Held in Escrow</option>
            <option value="REFUNDED">Refunded</option>
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setPeriodPreset('all');
              setFromDate(e.target.value);
            }}
            aria-label="From date"
            className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs text-slate-700 md:col-span-2"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setPeriodPreset('all');
              setToDate(e.target.value);
            }}
            aria-label="To date"
            className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs text-slate-700 md:col-span-2"
          />
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatus('ALL');
              setFromDate('');
              setToDate('');
              setPeriodPreset('all');
            }}
            className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 md:col-span-1"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-[#14532D]" />
            {translate(lang, 'paymentsTitle')}
          </div>
          <span className="text-xs text-slate-500">Tamper-evident hash-chained ledger · Auto Invoices enabled</span>
        </div>

        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading transactions…</p>
        ) : payments.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            No payment records match your filter. Completed bids, wallet top-ups, and escrow releases appear here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Product / Counterparty</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Invoice / Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => {
                  const statusColor =
                    p.status === 'COMPLETED'
                      ? 'text-emerald-700'
                      : p.status === 'PENDING' || p.status === 'HELD'
                        ? 'text-amber-700'
                        : 'text-sky-700';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-800">{p.txn_id}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {new Date(p.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{p.product_name}</p>
                        <p className="text-xs text-slate-500">
                          {p.counterparty_name} · {p.kind.replace(/_/g, ' ')}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{p.payment_method}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        ₹{p.amount.toLocaleString('en-IN')}
                      </td>
                      <td className={`px-4 py-3 text-xs font-semibold ${statusColor}`}>{p.status}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {p.order_id ? (
                            <button
                              type="button"
                              disabled={loadingInvoiceId === p.order_id}
                              onClick={() => void handleOpenOrderInvoice(p.order_id!)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-50"
                            >
                              {loadingInvoiceId === p.order_id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 text-amber-300" />
                              )}
                              Invoice
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => downloadSimplePaymentReceipt(p, user)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#14532D] hover:text-[#14532D]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {translate(lang, 'downloadReceipt')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Automated Order Invoice Preview Modal */}
      <InvoiceModal invoice={activeInvoice} onClose={() => setActiveInvoice(null)} />

      {/* Interactive Transaction Report Preview Modal */}
      {previewReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="txn-report-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#14532D] px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-amber-300" />
                <div>
                  <h3 id="txn-report-title" className="text-sm font-bold leading-tight">
                    Automated Transaction Report · {previewReport.report_id}
                  </h3>
                  <p className="text-[11px] text-emerald-200">
                    {previewReport.account.name} ({previewReport.account.role.toUpperCase()}) · Period: {previewReport.period_label}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => printTransactionReport(previewReport)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-xs font-bold text-[#14532D] hover:bg-amber-300"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => downloadTransactionReportCsv(previewReport)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadTransactionReportHtml(previewReport)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  HTML
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewReport(null)}
                  aria-label="Close transaction report"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-3.5">
                  <p className="text-[11px] text-slate-500">Total Volume</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#14532D] tabular-nums">
                    ₹{previewReport.summary.totalVolume.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-3.5">
                  <p className="text-[11px] text-slate-500">Completed / Settled</p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    ₹{previewReport.summary.completedAmount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-3.5">
                  <p className="text-[11px] text-slate-500">Held / Pending Escrow</p>
                  <p className="mt-1 font-mono text-lg font-bold text-amber-700 tabular-nums">
                    ₹{previewReport.summary.pendingEscrowAmount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8FAF8] p-3.5">
                  <p className="text-[11px] text-slate-500">Traded Quantity</p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {previewReport.summary.totalQtyKg.toLocaleString('en-IN')} kg
                  </p>
                </div>
              </div>

              {previewReport.crop_breakdown.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Crop-Wise Trade Summary
                  </h4>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-600">
                          <th className="px-3 py-2">Crop</th>
                          <th className="px-3 py-2 text-right">Orders</th>
                          <th className="px-3 py-2 text-right">Total Qty</th>
                          <th className="px-3 py-2 text-right">Avg Rate</th>
                          <th className="px-3 py-2 text-right">Total Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewReport.crop_breakdown.map((c) => (
                          <tr key={c.crop_slug}>
                            <td className="px-3 py-2 font-semibold text-slate-900">{c.crop_name}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{c.order_count}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {c.total_qty_kg.toLocaleString('en-IN')} kg
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              ₹{c.avg_rate.toLocaleString('en-IN')}/kg
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-[#14532D] tabular-nums">
                              ₹{c.total_amount.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {previewReport.monthly_breakdown.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Monthly Cashflow Breakdown
                  </h4>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-600">
                          <th className="px-3 py-2">Month</th>
                          <th className="px-3 py-2 text-right">Txns</th>
                          <th className="px-3 py-2 text-right">Completed</th>
                          <th className="px-3 py-2 text-right">Pending / Held</th>
                          <th className="px-3 py-2 text-right">Refunded</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewReport.monthly_breakdown.map((m) => (
                          <tr key={m.month}>
                            <td className="px-3 py-2 font-semibold text-slate-900">{m.month}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{m.count}</td>
                            <td className="px-3 py-2 text-right font-mono text-emerald-700 tabular-nums">
                              ₹{m.completed.toLocaleString('en-IN')}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-amber-700 tabular-nums">
                              ₹{m.pending.toLocaleString('en-IN')}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-sky-700 tabular-nums">
                              ₹{m.refunded.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-950">
                <strong>Audit Verification:</strong> SHA-256 Hash-Chained Ledger Verified ·{' '}
                {previewReport.payments.length} transactions included · Estimated Traditional Mandi Commission Saved:{' '}
                <strong className="font-mono">₹{previewReport.summary.farmerCommissionSaved.toLocaleString('en-IN')}</strong>.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
