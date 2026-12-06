import { describe, it, expect } from "vitest";
import {
  filterActiveProducts,
  filterByArchiveStatus,
  finalizeDependencyBreakdown,
  getProductCreatedAtMs,
  ProductDeleteBlockedError,
  selectNewAdditionsProducts,
  sortProductsNewestFirst,
} from "@/lib/product-filters";

const baseEmptyCounts = {
  variationIds: ["var-1"],
  salesOrders: 0,
  salesInvoices: 0,
  deliveryNotes: 0,
  purchaseOrders: 0,
  purchaseReceipts: 0,
  purchaseInvoices: 0,
  posReceipts: 0,
  stockLedgers: 0,
  stockBalances: 0,
  hasNonZeroStockBalance: false,
  nonZeroStockQty: 0,
  fifoLedgers: 0,
  priceListItems: 0,
};

describe("product-filters helpers", () => {
  const sampleProducts = [
    { id: "1", name: "Brake Pad", is_active: true },
    { id: "2", name: "Oil Filter", is_active: false },
    { id: "3", name: "Spark Plug", is_active: null },
  ];

  it("filterActiveProducts keeps active and nullish products while hiding archived", () => {
    expect(filterActiveProducts(sampleProducts).map((p) => p.id)).toEqual([
      "1",
      "3",
    ]);
    expect(filterActiveProducts(undefined)).toEqual([]);
  });

  it("filterByArchiveStatus separates active, archived, and all tabs cleanly", () => {
    expect(filterByArchiveStatus(sampleProducts, "active").map((p) => p.id)).toEqual([
      "1",
      "3",
    ]);
    expect(filterByArchiveStatus(sampleProducts, "archived").map((p) => p.id)).toEqual([
      "2",
    ]);
    expect(filterByArchiveStatus(sampleProducts, "all").map((p) => p.id)).toEqual([
      "1",
      "2",
      "3",
    ]);
  });

  it("allows delete when only catalog price list or zero-qty orphan balance exists", () => {
    const breakdown = finalizeDependencyBreakdown({
      ...baseEmptyCounts,
      priceListItems: 3,
      stockBalances: 1,
      hasNonZeroStockBalance: false,
      nonZeroStockQty: 0,
    });

    expect(breakdown.canDelete).toBe(true);
    expect(breakdown.blockingReasons).toEqual([]);
  });

  it("blocks delete with readable reasons when orders, ledgers, or negative/offsetting stock exist", () => {
    const soldBreakdown = finalizeDependencyBreakdown({
      ...baseEmptyCounts,
      salesOrders: 1,
      stockLedgers: 1,
      stockBalances: 1,
      hasNonZeroStockBalance: true,
      nonZeroStockQty: -1,
    });

    expect(soldBreakdown.canDelete).toBe(false);
    expect(soldBreakdown.blockingReasons).toEqual([
      "1 Sales Order item(s)",
      "1 Stock Ledger movement(s)",
      "Warehouse Stock Balance (-1 qty across 1 record(s))",
    ]);

    const err = new ProductDeleteBlockedError(soldBreakdown);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("ProductDeleteBlockedError");
    expect(err.message).toContain("1 Sales Order item(s)");

    const offsettingWarehouses = finalizeDependencyBreakdown({
      ...baseEmptyCounts,
      stockBalances: 2,
      hasNonZeroStockBalance: true,
      nonZeroStockQty: 0,
    });
    expect(offsettingWarehouses.canDelete).toBe(false);
    expect(offsettingWarehouses.blockingReasons).toHaveLength(1);
  });

  it("sorts newest products first and prioritizes New Arrivals by created_at DESC", () => {
    const unordered = [
      { id: "old-new", is_new: true, created_at: "2026-09-14T07:30:00Z" },
      { id: "mid-std", is_new: false, created_at: "2026-11-16T17:06:45Z" },
      { id: "brand-new", is_new: true, created_at: "2026-12-06T15:20:00Z" },
      { id: "invalid-date", is_new: false, createdAt: "not-a-date" },
    ];

    expect(getProductCreatedAtMs({ created_at: "not-a-date" })).toBe(0);

    const newest = sortProductsNewestFirst(unordered);
    expect(newest.map((p) => p.id)).toEqual([
      "brand-new",
      "mid-std",
      "old-new",
      "invalid-date",
    ]);
    // Verify original array wasn't mutated
    expect(unordered[0].id).toBe("old-new");

    const additions = selectNewAdditionsProducts(unordered);
    expect(additions.map((p) => p.id)).toEqual([
      "brand-new",
      "old-new",
      "mid-std",
      "invalid-date",
    ]);
  });
});
