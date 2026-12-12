import { describe, it, expect } from "vitest";
import { resolveDefaultWarehouse } from "@/modules/warehouse/domain/default-warehouse";

describe("resolveDefaultWarehouse", () => {
  it("returns null for empty or missing warehouse lists", () => {
    expect(resolveDefaultWarehouse(undefined)).toBeNull();
    expect(resolveDefaultWarehouse(null)).toBeNull();
    expect(resolveDefaultWarehouse([])).toBeNull();
  });

  it("prefers active warehouses over inactive ones", () => {
    const result = resolveDefaultWarehouse([
      { id: "w1", name: "Main Warehouse", code: "MAIN", is_active: false },
      { id: "w2", name: "Retail Store", code: "RET-01", is_active: true },
    ]);
    expect(result?.id).toBe("w2");
  });

  it("prefers main/primary/default/MDC warehouse over alphabetical order", () => {
    const result = resolveDefaultWarehouse([
      { id: "w-ret", name: "Gulshan Retail Store", code: "RET-01", is_active: true },
      { id: "w-main", name: "Main Distribution Center", code: "MDC-01", is_active: true },
    ]);
    expect(result?.id).toBe("w-main");
  });

  it("falls back to earliest created warehouse when no main keyword matches", () => {
    const result = resolveDefaultWarehouse([
      { id: "w2", name: "Alpha Store", code: "A1", is_active: true, created_at: "2026-02-01T00:00:00Z" },
      { id: "w1", name: "Beta Store", code: "B1", is_active: true, created_at: "2026-01-01T00:00:00Z" },
    ]);
    expect(result?.id).toBe("w1");
  });
});
