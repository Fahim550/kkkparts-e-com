import { describe, it, expect } from "vitest";
import {
  buildWarehouseLocationOptions,
  findBinIdForLocationValue,
} from "@/modules/warehouse/domain/location-options";

describe("warehouse location options helpers", () => {
  const zones = [
    {
      id: "z-1",
      warehouse_id: "wh-1",
      name: "Brakes & Suspension",
      code: "Z-BRK",
      created_at: null,
      updated_at: null,
      bins: [
        {
          id: "b-1",
          zone_id: "z-1",
          name: "Rack B1",
          code: "B1-A",
          barcode: "LOC-B1-A",
          created_at: null,
          updated_at: null,
        },
      ],
    },
    {
      id: "z-2",
      warehouse_id: "wh-1",
      name: "red shelf",
      code: "shelf-1",
      created_at: null,
      updated_at: null,
      bins: [],
    },
  ];

  it("builds options from both zones with bins and zones without bins", () => {
    const options = buildWarehouseLocationOptions(zones);
    expect(options).toEqual([
      {
        key: "bin:b-1",
        label: "Brakes & Suspension / Rack B1 (B1-A)",
        value: "Brakes & Suspension / Rack B1 (B1-A)",
        zoneId: "z-1",
        zoneName: "Brakes & Suspension",
        binId: "b-1",
      },
      {
        key: "zone:z-2",
        label: "red shelf (shelf-1)",
        value: "red shelf (shelf-1)",
        zoneId: "z-2",
        zoneName: "red shelf",
        binId: null,
      },
    ]);
  });

  it("resolves binId from a selected location string", () => {
    const options = buildWarehouseLocationOptions(zones);
    expect(
      findBinIdForLocationValue(options, "Brakes & Suspension / Rack B1 (B1-A)"),
    ).toBe("b-1");
    expect(findBinIdForLocationValue(options, "red shelf (shelf-1)")).toBeNull();
    expect(findBinIdForLocationValue(options, "")).toBeNull();
  });
});
