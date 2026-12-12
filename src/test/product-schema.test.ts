import { describe, it, expect } from "vitest";
import { ProductSchema } from "@/modules/product/domain/schemas";

describe("ProductSchema fixed-price validation", () => {
  it("validates product creation with only retail price and dealer price", () => {
    const parsed = ProductSchema.parse({
      item_code: "BP-100",
      name: "Front Brake Pad Set",
      price: 15,
      dealer_price: 12,
      category_id: "11111111-1111-4111-8111-111111111111",
      base_uom_id: "22222222-2222-4222-8222-222222222222",
      location: "Brakes / Rack B1 (B1-A)",
    });

    expect(parsed.price).toBe(15);
    expect(parsed.dealer_price).toBe(12);
    expect(parsed.original_price).toBeUndefined();
    expect(parsed.dealer_original_price).toBeUndefined();
  });

  it("still requires price and dealer_price", () => {
    const result = ProductSchema.safeParse({
      item_code: "BP-100",
      name: "Front Brake Pad Set",
      category_id: "11111111-1111-4111-8111-111111111111",
      base_uom_id: "22222222-2222-4222-8222-222222222222",
    });

    expect(result.success).toBe(false);
  });
});
