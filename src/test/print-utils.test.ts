import { describe, it, expect } from "vitest";
import { escapeHtml, resolvePrintAssetUrl } from "@/lib/print-utils";
import { normalizePrintableOrder } from "@/components/admin/InvoicePrint";

describe("print-utils helpers", () => {
  it("escapes HTML special characters and nullish values safely", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
    expect(escapeHtml(42)).toBe("42");
    expect(escapeHtml(`<script>alert("x'&")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&#39;&amp;&quot;)&lt;/script&gt;",
    );
  });

  it("resolves relative and absolute asset URLs cleanly", () => {
    expect(resolvePrintAssetUrl(null)).toBe("");
    expect(resolvePrintAssetUrl("   ")).toBe("");
    expect(resolvePrintAssetUrl("https://cdn.example.com/logo.png")).toBe(
      "https://cdn.example.com/logo.png",
    );
    expect(resolvePrintAssetUrl("data:image/png;base64,abc")).toBe(
      "data:image/png;base64,abc",
    );

    const origin = typeof window !== "undefined" ? window.location?.origin || "" : "";
    const expectedLeadingSlash = origin ? `${origin}/logo.png` : "/logo.png";
    const expectedNoSlash = origin ? `${origin}/assets/a.png` : "assets/a.png";
    expect(resolvePrintAssetUrl("/logo.png")).toBe(expectedLeadingSlash);
    expect(resolvePrintAssetUrl("assets/a.png")).toBe(expectedNoSlash);
  });
});

describe("normalizePrintableOrder", () => {
  it("handles ERP sales_orders lacking payment_method, total, size, and color", () => {
    const normalized = normalizePrintableOrder({
      id: "order-1",
      so_number: "SO-FLD-1009",
      order_date: "2026-12-01T10:00:00Z",
      status: "CONFIRMED",
      customers: {
        name: "Al Noor Auto Garage",
        contact_phone: "99112233",
        contact_email: "garage@example.com",
        shipping_address: "Sohar Industrial Area",
      },
      items: [
        {
          product_name: "Front Brake Pad Set",
          quantity_ordered: 2,
          unit_price: 12.5,
        },
      ],
    });

    expect(normalized.orderNumber).toBe("SO-FLD-1009");
    expect(normalized.customerName).toBe("Al Noor Auto Garage");
    expect(normalized.customerPhone).toBe("99112233");
    expect(normalized.paymentMethod).toBe("CASH / INVOICE");
    expect(normalized.statusLabel).toBe("Confirmed");
    expect(normalized.total).toBe(25);
    expect(normalized.items).toEqual([
      {
        name: "Front Brake Pad Set",
        size: "",
        color: "",
        quantity: 2,
        price: 12.5,
        lineTotal: 25,
      },
    ]);
  });

  it("handles POS receipts and missing/empty payloads without NaN or throwing", () => {
    const pos = normalizePrintableOrder({
      type: "pos_receipt",
      receipt_number: "POS-2026-044",
      transaction_date: "2026-12-02T14:30:00Z",
      total_amount: 18.75,
      items: [
        {
          quantity: 3,
          unit_price: 6.25,
          total_price: 18.75,
          product_variations: {
            products: { name: "Synthetic Oil 5W30" },
          },
        },
      ],
    });

    expect(pos.orderNumber).toBe("POS-2026-044");
    expect(pos.paymentMethod).toBe("POS");
    expect(pos.total).toBe(18.75);
    expect(pos.items[0].name).toBe("Synthetic Oil 5W30");

    const fallback = normalizePrintableOrder({});
    expect(fallback.orderNumber).toBe("-");
    expect(fallback.customerName).toBe("Walk-in Customer");
    expect(fallback.total).toBe(0);
    expect(Number.isNaN(fallback.total)).toBe(false);
    expect(fallback.items).toEqual([]);
  });
});
