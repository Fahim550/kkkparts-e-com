import type { DbOrder } from "@/hooks/useDatabase";
import {
  escapeHtml,
  printHtmlDocument,
  resolvePrintAssetUrl,
} from "@/lib/print-utils";

export interface NormalizedPrintableItem {
  name: string;
  size: string;
  color: string;
  quantity: number;
  price: number;
  lineTotal: number;
}

export interface NormalizedPrintableOrder {
  orderNumber: string;
  dateFormatted: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  paymentMethod: string;
  statusLabel: string;
  total: number;
  items: NormalizedPrintableItem[];
}

/**
 * Normalizes order data across e-commerce, sales_orders, field marketing, and POS receipts.
 */
export function normalizePrintableOrder(order: any): NormalizedPrintableOrder {
  const rawItems = Array.isArray(order?.items) ? order.items : [];
  const items: NormalizedPrintableItem[] = rawItems.map((item: any) => {
    const qty = Number(item?.quantity ?? item?.quantity_ordered ?? 1) || 1;
    const price = Number(item?.price ?? item?.unit_price ?? 0) || 0;
    const lineTotal = Number(item?.total_price ?? price * qty) || 0;
    return {
      name: String(
        item?.productName ||
          item?.name ||
          item?.product_name ||
          item?.product_variations?.products?.name ||
          "Item",
      ),
      size: item?.size ? String(item.size) : "",
      color: item?.color ? String(item.color) : "",
      quantity: qty,
      price,
      lineTotal,
    };
  });

  const rawDate =
    order?.created_at || order?.order_date || order?.transaction_date;
  const parsedDate = rawDate ? new Date(rawDate) : new Date();
  const dateFormatted = !isNaN(parsedDate.getTime())
    ? parsedDate.toLocaleDateString("en-GB")
    : new Date().toLocaleDateString("en-GB");

  const rawStatus = String(order?.status || "pending");
  const statusLabel =
    rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase();

  const rawPayment =
    order?.payment_method ||
    (order?.type === "pos_receipt" ? "POS" : "Cash / Invoice");

  const computedTotal =
    order?.total ??
    order?.total_amount ??
    items.reduce((sum, i) => sum + i.lineTotal, 0);

  return {
    orderNumber: String(
      order?.order_number ||
        order?.so_number ||
        order?.receipt_number ||
        order?.id ||
        "-",
    ),
    dateFormatted,
    customerName: String(
      order?.customer_name || order?.customers?.name || "Walk-in Customer",
    ),
    customerPhone: String(
      order?.customer_phone || order?.customers?.contact_phone || "",
    ),
    customerEmail: String(
      order?.customer_email || order?.customers?.contact_email || "",
    ),
    shippingAddress: String(
      order?.shipping_address || order?.customers?.shipping_address || "",
    ),
    paymentMethod: String(rawPayment).toUpperCase(),
    statusLabel,
    total: Number(computedTotal || 0),
    items,
  };
}

export const printInvoice = (order: DbOrder | any) => {
  const data = normalizePrintableOrder(order);
  const logoSrc = resolvePrintAssetUrl("/logo.png");
  const hasVariants = data.items.some((it) => it.size || it.color);

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice - ${escapeHtml(data.orderNumber)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #1a1a1a; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 32px; border-bottom: 3px solid #111; padding-bottom: 16px; }
    .logo { font-size: 26px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; }
    .invoice-title { text-align: right; }
    .invoice-title h2 { font-size: 24px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; }
    .invoice-title p { color: #666; font-size: 13px; margin-top: 4px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 24px; }
    .info-block h4 { font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #777; margin-bottom: 8px; }
    .info-block p { font-size: 13px; line-height: 1.6; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { background: #111; color: #fff; text-align: left; padding: 10px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; }
    td { padding: 10px 12px; border-bottom: 1px solid #eee; font-size: 13px; }
    tr:nth-child(even) { background: #f9f9f9; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    .totals { text-align: right; margin-top: 10px; }
    .totals .row { display: flex; justify-content: flex-end; gap: 40px; padding: 6px 0; font-size: 14px; }
    .totals .total-row { font-size: 18px; font-weight: 900; border-top: 2px solid #111; padding-top: 10px; margin-top: 6px; }
    .footer { margin-top: 40px; text-align: center; font-size: 12px; color: #777; border-top: 1px solid #eee; padding-top: 16px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">
      <img src="${escapeHtml(logoSrc)}" alt="kkkparts" style="max-height: 44px; width: auto;" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
      <span style="display:none;">kkkparts.com</span>
    </div>
    <div class="invoice-title">
      <h2>Invoice</h2>
      <p>${escapeHtml(data.orderNumber)} &middot; ${escapeHtml(data.dateFormatted)}</p>
    </div>
  </div>
  <div class="info-grid">
    <div class="info-block">
      <h4>Bill To</h4>
      <p><strong>${escapeHtml(data.customerName)}</strong></p>
      ${data.customerPhone ? `<p>${escapeHtml(data.customerPhone)}</p>` : ""}
      ${data.customerEmail ? `<p>${escapeHtml(data.customerEmail)}</p>` : ""}
      ${data.shippingAddress ? `<p>${escapeHtml(data.shippingAddress)}</p>` : ""}
    </div>
    <div class="info-block">
      <h4>Order Details</h4>
      <p><strong>Order:</strong> ${escapeHtml(data.orderNumber)}</p>
      <p><strong>Date:</strong> ${escapeHtml(data.dateFormatted)}</p>
      <p><strong>Payment:</strong> ${escapeHtml(data.paymentMethod)}</p>
      <p><strong>Status:</strong> ${escapeHtml(data.statusLabel)}</p>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:40px;">#</th>
        <th>Item</th>
        ${hasVariants ? "<th>Size</th><th>Color</th>" : ""}
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right">Price</th>
        <th style="text-align:right">Total</th>
      </tr>
    </thead>
    <tbody>
      ${
        data.items.length > 0
          ? data.items
              .map(
                (item, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(item.name)}</td>
          ${hasVariants ? `<td>${escapeHtml(item.size || "—")}</td><td>${escapeHtml(item.color || "—")}</td>` : ""}
          <td style="text-align:center;">${item.quantity}</td>
          <td style="text-align:right">OMR ${item.price.toFixed(3)}</td>
          <td style="text-align:right">OMR ${item.lineTotal.toFixed(3)}</td>
        </tr>
      `,
              )
              .join("")
          : `<tr><td colspan="${hasVariants ? 7 : 5}" style="text-align:center;color:#777;">No line items recorded</td></tr>`
      }
    </tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Subtotal:</span><span>OMR ${data.total.toFixed(3)}</span></div>
    <div class="row total-row"><span>Total:</span><span>OMR ${data.total.toFixed(3)}</span></div>
  </div>
  <div class="footer">
    <p>Thank you for shopping with kkkparts &middot; Oman</p>
  </div>
</body>
</html>`;

  printHtmlDocument(html);
};

export const printCourierSlip = (order: DbOrder | any) => {
  const data = normalizePrintableOrder(order);
  const logoSrc = resolvePrintAssetUrl("/logo.png");
  const totalQty = data.items.reduce((sum, i) => sum + i.quantity, 0);
  const isCod =
    data.paymentMethod.includes("COD") || data.paymentMethod.includes("CASH");

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Courier Slip - ${escapeHtml(data.orderNumber)}</title>
  <style>
    @page { size: auto; margin: 6mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: 'Segoe UI', Arial, sans-serif; padding: 16px; color: #1a1a1a; max-width: 400px; margin: 0 auto; background: #fff; }
    .slip { border: 2px solid #111; padding: 20px; }
    .slip-header { text-align: center; border-bottom: 2px dashed #ccc; padding-bottom: 14px; margin-bottom: 14px; }
    .slip-header h1 { font-size: 20px; font-weight: 900; text-transform: uppercase; letter-spacing: 2px; }
    .slip-header p { font-size: 11px; color: #666; margin-top: 4px; text-transform: uppercase; letter-spacing: 1px; }
    .section { margin-bottom: 14px; }
    .section-title { font-size: 10px; text-transform: uppercase; letter-spacing: 1.5px; color: #777; margin-bottom: 6px; font-weight: 700; }
    .field { font-size: 14px; line-height: 1.5; }
    .field strong { font-weight: 700; }
    .order-num { font-size: 20px; font-weight: 900; text-align: center; background: #111; color: #fff; padding: 10px; margin-bottom: 14px; letter-spacing: 1.5px; }
    .items-list { font-size: 12px; line-height: 1.7; }
    .cod-badge { text-align: center; background: #fef3c7; color: #92400e; font-weight: 900; font-size: 14px; padding: 8px; margin-top: 14px; text-transform: uppercase; letter-spacing: 1.5px; border: 2px solid #f59e0b; }
    .total-amount { text-align: center; font-size: 26px; font-weight: 900; margin-top: 12px; }
    .footer { text-align: center; margin-top: 14px; padding-top: 14px; border-top: 2px dashed #ccc; font-size: 10px; color: #777; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="slip">
    <div class="slip-header">
      <img src="${escapeHtml(logoSrc)}" alt="kkkparts.com" style="max-height: 40px; margin: 0 auto 8px; display:block;" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
      <h1 style="display:none;">kkkparts.com</h1>
      <p>Courier Delivery Slip</p>
    </div>
    <div class="order-num">${escapeHtml(data.orderNumber)}</div>
    <div class="section">
      <div class="section-title">Deliver To</div>
      <div class="field"><strong>${escapeHtml(data.customerName)}</strong></div>
      ${data.customerPhone ? `<div class="field">${escapeHtml(data.customerPhone)}</div>` : ""}
      ${data.shippingAddress ? `<div class="field">${escapeHtml(data.shippingAddress)}</div>` : ""}
    </div>
    <div class="section">
      <div class="section-title">Items (${totalQty} pcs)</div>
      <div class="items-list">
        ${
          data.items.length > 0
            ? data.items
                .map((item) => {
                  const meta = [
                    item.size ? `Size ${item.size}` : "",
                    item.color,
                  ]
                    .filter(Boolean)
                    .join(", ");
                  return `&bull; ${escapeHtml(item.name)}${meta ? ` &mdash; ${escapeHtml(meta)}` : ""} &times;${item.quantity}`;
                })
                .join("<br/>")
            : "No items"
        }
      </div>
    </div>
    <div class="cod-badge">${isCod ? "Cash on Delivery" : escapeHtml(data.paymentMethod)}</div>
    <div class="total-amount">OMR ${data.total.toFixed(3)}</div>
    <div class="footer">
      <p>Date: ${escapeHtml(data.dateFormatted)}</p>
    </div>
  </div>
</body>
</html>`;

  printHtmlDocument(html);
};
