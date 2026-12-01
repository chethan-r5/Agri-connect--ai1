import type { InvoiceDocument, PaymentRecord, TransactionReport, UserProfile } from '../types';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvSafeCell(val: unknown): string {
  let str = String(val ?? '').replace(/\r?\n/g, ' ');
  // Neutralize CSV formula injection in spreadsheet tools (Excel, Sheets, LibreOffice)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function amountInIndianWords(amount: number): string {
  const num = Math.round(Math.abs(amount));
  if (num === 0) return 'Rupees Zero Only';
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigit = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return `${tens[t]}${o ? ` ${ones[o]}` : ''}`;
  };

  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  if (crore) parts.push(`${twoDigit(crore)} Crore`);
  if (lakh) parts.push(`${twoDigit(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigit(thousand)} Thousand`);
  if (hundred) parts.push(`${ones[hundred]} Hundred`);
  if (rest) parts.push(twoDigit(rest));

  return `Rupees ${parts.join(' ')} Only`;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/**
 * Prints an HTML document cleanly via a hidden iframe (iframe-safe, never calls window.open).
 */
export function printHtmlDocument(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const runPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  };
  setTimeout(runPrint, 250);
}

export function buildInvoiceHtml(inv: InvoiceDocument): string {
  const issuedDate = new Date(inv.issued_at).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AgriConnect Invoice ${escapeHtml(inv.invoice_number)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #0f172a; background: #f8faf8; margin: 0; padding: 24px; }
    .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 32px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #14532d; padding-bottom: 18px; gap: 16px; }
    .brand { font-size: 22px; font-weight: 800; color: #14532d; letter-spacing: -0.02em; }
    .sub { font-size: 12px; color: #475569; margin-top: 2px; }
    .inv-meta { text-align: right; }
    .inv-title { font-size: 16px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    .badge { display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; background: #ecfdf5; color: #14532d; border: 1px solid #a7f3d0; }
    .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 22px; }
    .box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; background: #f8fafc; }
    .box h4 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #14532d; }
    .box p { margin: 2px 0; font-size: 13px; color: #334155; }
    .box strong { color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 24px; }
    th { background: #14532d; color: #ffffff; font-size: 12px; text-align: left; padding: 10px 12px; }
    th.num, td.num { text-align: right; }
    td { padding: 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; vertical-align: top; }
    .totals { margin-top: 18px; margin-left: auto; width: 320px; }
    .totals-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; color: #334155; border-bottom: 1px solid #f1f5f9; }
    .totals-grand { display: flex; justify-content: space-between; padding: 12px 0 6px; font-size: 18px; font-weight: 800; color: #14532d; border-top: 2px solid #14532d; margin-top: 4px; }
    .words { margin-top: 14px; padding: 10px 14px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 12px; color: #14532d; }
    .audit { margin-top: 18px; padding: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 11px; color: #475569; line-height: 1.6; }
    .print-bar { max-width: 820px; margin: 0 auto 14px; display: flex; justify-content: flex-end; }
    .print-btn { background: #14532d; color: #fff; border: 0; border-radius: 8px; padding: 9px 16px; font-size: 13px; font-weight: 600; cursor: pointer; }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { border: 0; border-radius: 0; padding: 12px; max-width: none; }
      .print-bar { display: none; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">AgriConnect AI</div>
        <div class="sub">Automated Direct-Farm Agricultural Trade Invoice</div>
        <div class="sub">AgriShield Escrow &amp; Digital Quality Passport Settlement</div>
      </div>
      <div class="inv-meta">
        <div class="inv-title">Tax / Direct-Sale Invoice</div>
        <div class="mono" style="font-weight:700;font-size:14px;margin-top:4px">${escapeHtml(inv.invoice_number)}</div>
        <div class="sub">Order Ref: <span class="mono">${escapeHtml(inv.txn_id)}</span></div>
        <div class="sub">Issued: ${escapeHtml(issuedDate)}</div>
        <span class="badge">${escapeHtml(inv.order_state.replace(/_/g, ' '))} · ${escapeHtml(inv.payment_status)}</span>
      </div>
    </div>

    <div class="parties">
      <div class="box">
        <h4>Seller (Verified Farmer — 0% Commission)</h4>
        <p><strong>${escapeHtml(inv.seller.name)}</strong></p>
        <p>${escapeHtml(inv.seller.village ? `${inv.seller.village}, ` : '')}${escapeHtml(inv.seller.district)}, ${escapeHtml(inv.seller.state)}</p>
        <p>Contact: <span class="mono">${escapeHtml(inv.seller.phone)}</span></p>
        <p>Verification: ${inv.seller.verified ? 'AgriConnect Verified Grower' : 'Registered Grower'}</p>
      </div>
      <div class="box">
        <h4>Buyer (Billed To)</h4>
        <p><strong>${escapeHtml(inv.buyer.name)}</strong></p>
        <p>${escapeHtml(inv.buyer.buyer_type || 'Registered Buyer')}</p>
        <p>${escapeHtml(inv.buyer.district)}, ${escapeHtml(inv.buyer.state)}</p>
        ${inv.buyer.gst_number ? `<p>GSTIN: <span class="mono">${escapeHtml(inv.buyer.gst_number)}</span></p>` : ''}
        <p>Payment Mode: ${escapeHtml(inv.payment_method)}</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Produce Description</th>
          <th>HSN</th>
          <th>Grade</th>
          <th class="num">Qty</th>
          <th class="num">Rate (₹/${escapeHtml(inv.item.unit)})</th>
          <th class="num">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${escapeHtml(inv.item.crop_name)}</strong>
            <div style="font-size:12px;color:#64748b;margin-top:2px">
              Variety: ${escapeHtml(inv.item.variety)} · Harvest Date: ${escapeHtml(inv.item.harvest_date)}
            </div>
          </td>
          <td class="mono">${escapeHtml(inv.item.hsn_code)}</td>
          <td>Grade ${escapeHtml(inv.item.grade)}</td>
          <td class="num mono">${inv.item.qty.toLocaleString('en-IN')} ${escapeHtml(inv.item.unit)}</td>
          <td class="num mono">₹${inv.item.unit_price.toLocaleString('en-IN')}</td>
          <td class="num mono"><strong>₹${inv.item.subtotal.toLocaleString('en-IN')}</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="totals">
      <div class="totals-row">
        <span>Produce Subtotal</span>
        <span class="mono">₹${inv.item.subtotal.toLocaleString('en-IN')}</span>
      </div>
      <div class="totals-row">
        <span>Farmer Platform Commission (0%)</span>
        <span class="mono">₹0</span>
      </div>
      <div class="totals-row">
        <span>GST (${inv.item.gst_pct}% — Raw Agri Produce)</span>
        <span class="mono">₹${inv.item.gst_amount.toLocaleString('en-IN')}</span>
      </div>
      <div class="totals-grand">
        <span>Grand Total</span>
        <span class="mono">₹${inv.item.total_amount.toLocaleString('en-IN')}</span>
      </div>
    </div>

    <div class="words">
      <strong>Amount in Words:</strong> ${escapeHtml(amountInIndianWords(inv.item.total_amount))}<br />
      <span>${escapeHtml(inv.item.gst_note)}</span>
    </div>

    <div class="audit">
      <div><strong>AgriShield QR Quality Passport Hash:</strong> <span class="mono">${escapeHtml(inv.passport_hash)}</span></div>
      <div><strong>Ledger Integrity SHA-256 Hash:</strong> <span class="mono">${escapeHtml(inv.ledger_hash)}</span></div>
      ${inv.dispatch_note ? `<div><strong>Dispatch Seal Note:</strong> ${escapeHtml(inv.dispatch_note)}</div>` : ''}
      <div style="margin-top:6px;color:#64748b">This is a computer-generated automated invoice issued by AgriConnect AI and requires no physical signature.</div>
    </div>
  </div>
</body>
</html>`;
}

export function downloadInvoiceHtml(inv: InvoiceDocument) {
  triggerDownload(
    buildInvoiceHtml(inv),
    `AgriConnect_Invoice_${inv.invoice_number}.html`,
    'text/html;charset=utf-8'
  );
}

export function printInvoice(inv: InvoiceDocument) {
  printHtmlDocument(buildInvoiceHtml(inv));
}

export function buildTransactionReportHtml(report: TransactionReport): string {
  const genDate = new Date(report.generated_at).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const cropRows = report.crop_breakdown
    .map(
      (c) => `<tr>
        <td><strong>${escapeHtml(c.crop_name)}</strong></td>
        <td class="num mono">${c.order_count}</td>
        <td class="num mono">${c.total_qty_kg.toLocaleString('en-IN')} kg</td>
        <td class="num mono">₹${c.avg_rate.toLocaleString('en-IN')}/kg</td>
        <td class="num mono"><strong>₹${c.total_amount.toLocaleString('en-IN')}</strong></td>
      </tr>`
    )
    .join('');

  const monthRows = report.monthly_breakdown
    .map(
      (m) => `<tr>
        <td><strong>${escapeHtml(m.month)}</strong></td>
        <td class="num mono">${m.count}</td>
        <td class="num mono">₹${m.completed.toLocaleString('en-IN')}</td>
        <td class="num mono">₹${m.pending.toLocaleString('en-IN')}</td>
        <td class="num mono">₹${m.refunded.toLocaleString('en-IN')}</td>
      </tr>`
    )
    .join('');

  const txRows = report.payments
    .map(
      (p) => `<tr>
        <td class="mono">${escapeHtml(p.txn_id)}</td>
        <td>${escapeHtml(
          new Date(p.created_at).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        )}</td>
        <td><strong>${escapeHtml(p.product_name)}</strong><div style="font-size:11px;color:#64748b">${escapeHtml(p.counterparty_name)} · ${escapeHtml(p.kind.replace(/_/g, ' '))}</div></td>
        <td>${escapeHtml(p.payment_method)}</td>
        <td>${escapeHtml(p.status)}</td>
        <td class="num mono"><strong>₹${p.amount.toLocaleString('en-IN')}</strong></td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AgriConnect Transaction Report ${escapeHtml(report.report_id)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #0f172a; background: #f8faf8; margin: 0; padding: 24px; }
    .sheet { max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 32px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #14532d; padding-bottom: 16px; gap: 16px; }
    .brand { font-size: 22px; font-weight: 800; color: #14532d; }
    .sub { font-size: 12px; color: #475569; margin-top: 2px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-top: 20px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; background: #f8fafc; }
    .kpi .lbl { font-size: 11px; color: #64748b; }
    .kpi .val { font-size: 19px; font-weight: 800; color: #14532d; margin-top: 4px; }
    h3 { margin: 26px 0 10px; font-size: 14px; color: #0f172a; border-left: 3px solid #14532d; padding-left: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #f1f5f9; color: #334155; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; text-align: left; padding: 9px 10px; border-bottom: 1px solid #cbd5e1; }
    th.num, td.num { text-align: right; }
    td { padding: 9px 10px; border-bottom: 1px solid #f1f5f9; font-size: 12px; vertical-align: top; }
    .foot { margin-top: 24px; padding: 12px 14px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 11px; color: #14532d; }
    .print-bar { max-width: 960px; margin: 0 auto 14px; display: flex; justify-content: flex-end; }
    .print-btn { background: #14532d; color: #fff; border: 0; border-radius: 8px; padding: 9px 16px; font-size: 13px; font-weight: 600; cursor: pointer; }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { border: 0; border-radius: 0; padding: 10px; max-width: none; }
      .print-bar { display: none; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">AgriConnect AI</div>
        <div class="sub">Automated Financial &amp; Escrow Transaction Report</div>
        <div class="sub">Account: <strong>${escapeHtml(report.account.name)}</strong> (${escapeHtml(report.account.role.toUpperCase())}) · ${escapeHtml(report.account.district)}, ${escapeHtml(report.account.state)}</div>
        ${report.account.gst_number ? `<div class="sub">GSTIN: <span class="mono">${escapeHtml(report.account.gst_number)}</span></div>` : ''}
      </div>
      <div style="text-align:right">
        <div class="mono" style="font-weight:700;font-size:14px">${escapeHtml(report.report_id)}</div>
        <div class="sub">Period: <strong>${escapeHtml(report.period_label)}</strong></div>
        <div class="sub">Generated: ${escapeHtml(genDate)}</div>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi">
        <div class="lbl">Total Recorded Volume</div>
        <div class="val mono">₹${report.summary.totalVolume.toLocaleString('en-IN')}</div>
      </div>
      <div class="kpi">
        <div class="lbl">${report.account.role === 'farmer' ? 'Settled Earnings' : 'Completed Payments'}</div>
        <div class="val mono">₹${report.summary.completedAmount.toLocaleString('en-IN')}</div>
      </div>
      <div class="kpi">
        <div class="lbl">Pending / Held Escrow</div>
        <div class="val mono" style="color:#b45309">₹${report.summary.pendingEscrowAmount.toLocaleString('en-IN')}</div>
      </div>
      <div class="kpi">
        <div class="lbl">Orders &amp; Quantity</div>
        <div class="val mono" style="color:#0f172a">${report.summary.totalOrders} · ${report.summary.totalQtyKg.toLocaleString('en-IN')} kg</div>
      </div>
    </div>

    ${
      report.crop_breakdown.length > 0
        ? `<h3>Crop-Wise Trade Summary</h3>
           <table>
             <thead><tr><th>Crop</th><th class="num">Orders</th><th class="num">Total Quantity</th><th class="num">Avg Rate</th><th class="num">Total Value</th></tr></thead>
             <tbody>${cropRows}</tbody>
           </table>`
        : ''
    }

    ${
      report.monthly_breakdown.length > 0
        ? `<h3>Monthly Cashflow Summary</h3>
           <table>
             <thead><tr><th>Month</th><th class="num">Transactions</th><th class="num">Completed / Settled</th><th class="num">Held / Pending</th><th class="num">Refunded</th></tr></thead>
             <tbody>${monthRows}</tbody>
           </table>`
        : ''
    }

    <h3>Itemized Transaction Ledger (${report.payments.length} Records)</h3>
    <table>
      <thead>
        <tr>
          <th>Transaction ID</th>
          <th>Date</th>
          <th>Product &amp; Counterparty</th>
          <th>Method</th>
          <th>Status</th>
          <th class="num">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${txRows || '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:18px">No transactions recorded in this date range.</td></tr>'}
      </tbody>
    </table>

    <div class="foot">
      <strong>AgriShield Audit Status:</strong> ${report.ledger_valid ? 'SHA-256 Hash-Chained Ledger Verified ✓' : 'Pending Review'} ·
      Estimated Middleman Commission Saved (at 0% Farmer Fee): <strong class="mono">₹${report.summary.farmerCommissionSaved.toLocaleString('en-IN')}</strong> ·
      Suitable for bank loans, KCC verification, and accounting books.
    </div>
  </div>
</body>
</html>`;
}

export function downloadTransactionReportHtml(report: TransactionReport) {
  triggerDownload(
    buildTransactionReportHtml(report),
    `AgriConnect_Transaction_Report_${report.report_id}.html`,
    'text/html;charset=utf-8'
  );
}

export function printTransactionReport(report: TransactionReport) {
  printHtmlDocument(buildTransactionReportHtml(report));
}

export function downloadTransactionReportCsv(report: TransactionReport) {
  const headers = [
    'Transaction ID',
    'Date (IST)',
    'Account Holder',
    'Role',
    'Counterparty',
    'Product / Description',
    'Transaction Type',
    'Order ID',
    'Payment Method',
    'Status',
    'Amount (INR)',
    'SHA-256 Ledger Hash',
  ];

  const rows = report.payments.map((p) => [
    p.txn_id,
    new Date(p.created_at).toLocaleString('en-IN'),
    report.account.name,
    report.account.role.toUpperCase(),
    p.counterparty_name,
    p.product_name,
    p.kind.replace(/_/g, ' '),
    p.order_id ?? '',
    p.payment_method,
    p.status,
    p.amount,
    p.hash,
  ]);

  const csvBody = [
    headers.map(csvSafeCell).join(','),
    ...rows.map((r) => r.map(csvSafeCell).join(',')),
  ].join('\r\n');

  // UTF-8 BOM ensures Excel opens Indian Rupee symbols and Unicode names cleanly
  triggerDownload(
    `\uFEFF${csvBody}`,
    `AgriConnect_Transaction_Report_${report.report_id}.csv`,
    'text/csv;charset=utf-8'
  );
}

export function downloadSimplePaymentReceipt(rec: PaymentRecord, user: UserProfile) {
  const dateStr = new Date(rec.created_at).toLocaleString('en-IN');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AgriConnect Receipt - ${escapeHtml(rec.txn_id)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #f8faf8; padding: 32px; }
    .card { max-width: 640px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
    .head { display: flex; justify-content: space-between; border-bottom: 2px solid #14532d; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 800; color: #14532d; }
    .muted { color: #64748b; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    td { padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
    td.label { color: #64748b; width: 42%; }
    td.val { font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
    .total { font-size: 22px; color: #14532d; }
    .hash { margin-top: 20px; padding: 12px; background: #f8fafc; border-radius: 8px; font-family: monospace; font-size: 11px; color: #475569; word-break: break-all; }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div>
        <div class="brand">AgriConnect AI</div>
        <div class="muted">Official AgriShield Escrow &amp; Payment Receipt</div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700;font-family:monospace">${escapeHtml(rec.txn_id)}</div>
        <div class="muted">${escapeHtml(dateStr)}</div>
      </div>
    </div>
    <table>
      <tr><td class="label">Account Holder</td><td class="val">${escapeHtml(user.name)} (${escapeHtml(user.role.toUpperCase())})</td></tr>
      <tr><td class="label">Counterparty</td><td class="val">${escapeHtml(rec.counterparty_name)}</td></tr>
      <tr><td class="label">Product / Description</td><td class="val">${escapeHtml(rec.product_name)}</td></tr>
      <tr><td class="label">Transaction Type</td><td class="val">${escapeHtml(rec.kind.replace(/_/g, ' '))}</td></tr>
      <tr><td class="label">Payment Method</td><td class="val">${escapeHtml(rec.payment_method)}</td></tr>
      <tr><td class="label">Status</td><td class="val">${escapeHtml(rec.status)}</td></tr>
      <tr><td class="label">Amount</td><td class="val total">₹${rec.amount.toLocaleString('en-IN')}</td></tr>
    </table>
    <div class="hash">
      <strong>Ledger Integrity SHA-256 Hash:</strong><br />
      ${escapeHtml(rec.hash)}
    </div>
  </div>
</body>
</html>`;

  triggerDownload(html, `AgriConnect_Receipt_${rec.txn_id}.html`, 'text/html;charset=utf-8');
}
