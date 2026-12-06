import { describe, it, expect } from "vitest";
import {
  filterActiveProducts,
  filterByArchiveStatus,
  finalizeDependencyBreakdown,
  ProductDeleteBlockedError,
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
});
