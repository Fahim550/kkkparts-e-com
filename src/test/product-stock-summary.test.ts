import { describe, it, expect } from "vitest";
import {
  buildProductStockMap,
  getDisplayStockForWarehouse,
  matchesStockFilter,
} from "@/modules/product/domain/stock-summary";

describe("product stock summary helpers", () => {
  const warehouses = [
    { id: "wh-main", name: "Main Warehouse" },
    { id: "wh-branch", name: "Branch Store" },
  ];

  const products = [
    {
      id: "prod-1",
      variations: [
        { id: "var-1a", sku: "BP-001-L" },
        { id: "var-1b", sku: "BP-001-R" },
      ],
    },
    {
      id: "prod-2",
      variations: [{ id: "var-2a", sku: "OF-002" }],
    },
    {
      id: "prod-3",
      variations: [{ id: "var-3a", sku: "SP-003" }],
    },
  ];

  const stockRows = [
    // Multiple bins/batches for var-1a in Main Warehouse should sum together
    {
      variation_id: "var-1a",
      warehouse_id: "wh-main",
      quantity: 5,
      warehouses: { id: "wh-main", name: "Main Warehouse" },
    },
    {
      variation_id: "var-1a",
      warehouse_id: "wh-main",
      quantity: 7,
      warehouses: { id: "wh-main", name: "Main Warehouse" },
    },
    // Second variation in Branch Store
    {
      variation_id: "var-1b",
      warehouse_id: "wh-branch",
      quantity: 4,
      warehouses: { id: "wh-branch", name: "Branch Store" },
    },
    // Negative stock on prod-2
    {
      variation_id: "var-2a",
      warehouse_id: "wh-main",
      quantity: -3,
      warehouses: [{ id: "wh-main", name: "Main Warehouse" }],
    },
  ];

  it("aggregates variation, bin, and warehouse quantities per product", () => {
    const stockMap = buildProductStockMap(products, stockRows, warehouses);

    const p1 = stockMap.get("prod-1");
    expect(p1).toBeDefined();
    expect(p1?.totalQuantity).toBe(16);
    expect(p1?.warehouses).toEqual([
      { warehouseId: "wh-main", warehouseName: "Main Warehouse", quantity: 12 },
      { warehouseId: "wh-branch", warehouseName: "Branch Store", quantity: 4 },
    ]);
    expect(p1?.variations).toEqual([
      {
        variationId: "var-1a",
        sku: "BP-001-L",
        totalQuantity: 12,
        warehouses: [
          { warehouseId: "wh-main", warehouseName: "Main Warehouse", quantity: 12 },
        ],
      },
      {
        variationId: "var-1b",
        sku: "BP-001-R",
        totalQuantity: 4,
        warehouses: [
          { warehouseId: "wh-branch", warehouseName: "Branch Store", quantity: 4 },
        ],
      },
    ]);

    const p2 = stockMap.get("prod-2");
    expect(p2?.totalQuantity).toBe(-3);
    expect(p2?.warehouses).toEqual([
      { warehouseId: "wh-main", warehouseName: "Main Warehouse", quantity: -3 },
    ]);

    const p3 = stockMap.get("prod-3");
    expect(p3?.totalQuantity).toBe(0);
    expect(p3?.warehouses).toEqual([]);
  });

  it("returns warehouse-specific or total display quantity", () => {
    const stockMap = buildProductStockMap(products, stockRows, warehouses);
    const p1 = stockMap.get("prod-1");

    expect(getDisplayStockForWarehouse(p1, "all")).toBe(16);
    expect(getDisplayStockForWarehouse(p1, "wh-main")).toBe(12);
    expect(getDisplayStockForWarehouse(p1, "wh-branch")).toBe(4);
    expect(getDisplayStockForWarehouse(p1, "wh-missing")).toBe(0);
    expect(getDisplayStockForWarehouse(undefined, "all")).toBe(0);
  });

  it("filters quantities accurately by stock filter mode", () => {
    expect(matchesStockFilter(5, "in_stock")).toBe(true);
    expect(matchesStockFilter(0, "in_stock")).toBe(false);
    expect(matchesStockFilter(-2, "in_stock")).toBe(false);

    expect(matchesStockFilter(0, "out_of_stock")).toBe(true);
    expect(matchesStockFilter(1, "out_of_stock")).toBe(false);
    expect(matchesStockFilter(-1, "out_of_stock")).toBe(false);

    expect(matchesStockFilter(-1, "negative")).toBe(true);
    expect(matchesStockFilter(0, "negative")).toBe(false);

    expect(matchesStockFilter(-1, "all")).toBe(true);
    expect(matchesStockFilter(0, "all")).toBe(true);
    expect(matchesStockFilter(10, "all")).toBe(true);
  });
});
