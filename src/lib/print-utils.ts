/**
 * Escapes special HTML characters to prevent broken markup or injection in print documents.
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Resolves relative image URLs against window.location.origin for isolated print iframes.
 */
export function resolvePrintAssetUrl(url?: string | null): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
  }
  return trimmed;
}

/**
 * Prints an HTML document reliably via a hidden iframe without triggering popup blockers.
 */
export function printHtmlDocument(html: string): void {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    document.body.removeChild(iframe);
    return;
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (document.body.contains(iframe)) {
      document.body.removeChild(iframe);
    }
  };

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      win.focus();
      win.addEventListener("afterprint", cleanup, { once: true });
      win.print();
    } catch {
      cleanup();
      return;
    }
    // Safety fallback in case browser doesn't fire afterprint on iframe
    setTimeout(cleanup, 60_000);
  };

  doc.open();
  doc.write(html);
  doc.close();

  const waitForImagesAndPrint = () => {
    const imgs = Array.from(doc.images || []);
    const pending = imgs.filter((img) => !img.complete);
    if (pending.length === 0) {
      setTimeout(triggerPrint, 80);
      return;
    }

    let remaining = pending.length;
    const onDone = () => {
      remaining -= 1;
      if (remaining <= 0) {
        setTimeout(triggerPrint, 80);
      }
    };

    pending.forEach((img) => {
      img.addEventListener("load", onDone, { once: true });
      img.addEventListener("error", onDone, { once: true });
    });

    // Never stall printing longer than 1.5s waiting on an external image
    setTimeout(triggerPrint, 1500);
  };

  if (doc.readyState === "complete") {
    waitForImagesAndPrint();
  } else {
    win.addEventListener("load", waitForImagesAndPrint, { once: true });
    setTimeout(triggerPrint, 1200);
  }
}

export interface StatementTransactionRow {
  type: string;
  reference_number?: string | null;
  date?: string | null;
  amount: number;
  balance: number;
  status?: string | null;
}

export interface PartyStatementPrintPayload {
  title: string;
  partyLabel: string;
  partyName: string;
  partyPhone?: string | null;
  partyEmail?: string | null;
  partyAddress?: string | null;
  totalBalance: number;
  shopName?: string;
  shopLogo?: string;
  shopAddress?: string;
  shopPhone?: string;
  transactions: StatementTransactionRow[];
}

/**
 * Prints a clean A4 account statement for a supplier or customer/dealer.
 */
export function printPartyStatement(payload: PartyStatementPrintPayload): void {
  const shopName = escapeHtml(payload.shopName || "KKK PARTS");
  const logoSrc = resolvePrintAssetUrl(payload.shopLogo || "/logo.png");
  const today = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const totalAmount = payload.transactions.reduce(
    (sum, t) => sum + Number(t.amount || 0),
    0,
  );
  const totalTxBalance = payload.transactions.reduce(
    (sum, t) => sum + Number(t.balance || 0),
    0,
  );

  const rowsHtml =
    payload.transactions.length > 0
      ? payload.transactions
          .map((item, idx) => {
            const d = item.date ? new Date(item.date) : null;
            const dateStr =
              d && !isNaN(d.getTime())
                ? d.toLocaleDateString("en-GB")
                : "-";
            const statusText =
              item.status || (Number(item.balance) > 0 ? "Due" : "Paid");
            return `
              <tr>
                <td>${idx + 1}</td>
                <td>${escapeHtml(item.type)}</td>
                <td class="mono">${escapeHtml(item.reference_number || "-")}</td>
                <td>${escapeHtml(dateStr)}</td>
                <td class="num">OMR ${Number(item.amount || 0).toFixed(3)}</td>
                <td class="num ${Number(item.balance) > 0 ? "due" : "paid"}">OMR ${Number(item.balance || 0).toFixed(3)}</td>
                <td>${escapeHtml(statusText)}</td>
              </tr>
            `;
          })
          .join("")
      : `<tr><td colspan="7" style="text-align:center; padding: 24px; color: #64748b;">No transactions found.</td></tr>`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(payload.title)} - ${escapeHtml(payload.partyName)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.45; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { max-height: 44px; max-width: 140px; object-fit: contain; }
    .brand h1 { font-size: 20px; font-weight: 800; letter-spacing: 0.5px; }
    .brand p { font-size: 11px; color: #475569; margin-top: 2px; }
    .doc-meta { text-align: right; }
    .doc-meta h2 { font-size: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #1e3a8a; }
    .doc-meta p { font-size: 11px; color: #475569; margin-top: 3px; }
    .party-box { display: flex; justify-content: space-between; align-items: center; border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 12px 16px; margin-bottom: 18px; }
    .party-info h3 { font-size: 15px; font-weight: 700; text-transform: uppercase; margin-bottom: 3px; }
    .party-info p { font-size: 11px; color: #475569; }
    .balance-box { text-align: right; }
    .balance-box .label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px; color: #64748b; font-weight: 700; }
    .balance-box .value { font-size: 18px; font-weight: 800; color: ${payload.totalBalance > 0 ? "#dc2626" : "#059669"}; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: #0f172a; color: #fff; text-align: left; padding: 8px 10px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.6px; }
    td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-size: 11px; }
    tr:nth-child(even) td { background: #f8fafc; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    .num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; }
    .due { color: #dc2626; font-weight: 700; }
    .paid { color: #059669; font-weight: 600; }
    tfoot td { background: #f1f5f9 !important; font-weight: 800; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; }
    .footer { margin-top: 24px; text-align: center; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" alt="${shopName}" onerror="this.style.display='none'" />` : ""}
      <div>
        <h1>${shopName}</h1>
        ${payload.shopAddress ? `<p>${escapeHtml(payload.shopAddress)}</p>` : ""}
        ${payload.shopPhone ? `<p>Tel: ${escapeHtml(payload.shopPhone)}</p>` : ""}
      </div>
    </div>
    <div class="doc-meta">
      <h2>${escapeHtml(payload.title)}</h2>
      <p>Statement Date: ${escapeHtml(today)}</p>
      <p>Entries: ${payload.transactions.length}</p>
    </div>
  </div>

  <div class="party-box">
    <div class="party-info">
      <div style="font-size:10px; text-transform:uppercase; color:#64748b; font-weight:700; margin-bottom:2px;">${escapeHtml(payload.partyLabel)}</div>
      <h3>${escapeHtml(payload.partyName)}</h3>
      ${payload.partyPhone ? `<p>Phone: ${escapeHtml(payload.partyPhone)}</p>` : ""}
      ${payload.partyEmail ? `<p>Email: ${escapeHtml(payload.partyEmail)}</p>` : ""}
      ${payload.partyAddress ? `<p>Address: ${escapeHtml(payload.partyAddress)}</p>` : ""}
    </div>
    <div class="balance-box">
      <div class="label">Total Due Balance</div>
      <div class="value">OMR ${Number(payload.totalBalance || 0).toFixed(3)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:32px;">#</th>
        <th>Type</th>
        <th>Reference No.</th>
        <th>Date</th>
        <th class="num">Total</th>
        <th class="num">Balance Due</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">Summary Total (${payload.transactions.length} transactions)</td>
        <td class="num">OMR ${totalAmount.toFixed(3)}</td>
        <td class="num ${totalTxBalance > 0 ? "due" : "paid"}">OMR ${totalTxBalance.toFixed(3)}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>

  <div class="footer">
    Generated from ${shopName} ERP System &middot; ${escapeHtml(today)}
  </div>
</body>
</html>`;

  printHtmlDocument(html);
}
