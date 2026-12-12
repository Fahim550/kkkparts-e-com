import { describe, it, expect } from "vitest";
import {
  evaluateCartDiscountRules,
  getCartItemUnitPrice,
  isDealerGroup,
  resolveUnitPriceForCustomer,
  type DiscountRuleLike,
} from "@/lib/dealer-pricing";
import type { CartItem } from "@/context/CartContext";

const makeItem = (overrides?: Partial<CartItem>): CartItem => ({
  product: {
    id: "prod-1",
    name: "Brake Pads",
    brand: "Toyota",
    price: 100,
    dealerPrice: 80,
    category: "Brakes",
    image: "/placeholder.svg",
  },
  quantity: 2,
  size: 0,
  color: "Standard",
  ...overrides,
});

describe("getCartItemUnitPrice", () => {
  it("uses dealerPrice for approved dealers and retail price for regular customers", () => {
    const item = makeItem();
    expect(getCartItemUnitPrice(item, true)).toBe(80);
    expect(getCartItemUnitPrice(item, false)).toBe(100);
  });

  it("falls back to price when dealerPrice is not set", () => {
    const item = makeItem({
      product: {
        id: "prod-2",
        name: "Spark Plug",
        brand: "NGK",
        price: 25,
        category: "Ignition",
        image: "/placeholder.svg",
      },
    });
    expect(getCartItemUnitPrice(item, true)).toBe(25);
  });
});

describe("evaluateCartDiscountRules", () => {
  const dealerRule: DiscountRuleLike = {
    id: "rule-dealer-10",
    name: "Approved Dealer 10% Off",
    priority: 10,
    discount_type: "Percentage",
    discount_value: 10,
    is_active: true,
    discount_rule_conditions: [
      { condition_type: "CUSTOMER_GROUP", condition_value: "Dealer" },
    ],
  };

  it("automatically applies dealer group discount rules for approved dealers", () => {
    const items = [makeItem({ quantity: 2 })]; // 2 * 80 = 160
    const result = evaluateCartDiscountRules({
      rules: [dealerRule],
      items,
      isDealer: true,
      userId: "dealer-1",
    });

    expect(result.autoDiscountAmount).toBe(16);
    expect(result.appliedRules).toEqual([
      { id: "rule-dealer-10", name: "Approved Dealer 10% Off", amount: 16 },
    ]);
  });

  it("does not apply dealer group rules to non-dealer customers", () => {
    const items = [makeItem({ quantity: 2 })];
    const result = evaluateCartDiscountRules({
      rules: [dealerRule],
      items,
      isDealer: false,
      userId: null,
    });

    expect(result.autoDiscountAmount).toBe(0);
    expect(result.appliedRules).toEqual([]);
  });

  it("evaluates MIN_QUANTITY and PRODUCT conditions accurately", () => {
    const bulkRule: DiscountRuleLike = {
      id: "rule-bulk",
      name: "Bulk 5+ OMR 5 Off",
      priority: 5,
      discount_type: "Fixed Amount",
      discount_value: 5,
      is_active: true,
      discount_rule_conditions: [
        { condition_type: "CUSTOMER_GROUP", condition_value: "Wholesale" },
        { condition_type: "PRODUCT", condition_value: "prod-1" },
        { condition_type: "MIN_QUANTITY", condition_value: "5" },
      ],
    };

    expect(
      evaluateCartDiscountRules({
        rules: [bulkRule],
        items: [makeItem({ quantity: 4 })],
        isDealer: true,
      }).autoDiscountAmount,
    ).toBe(0);

    expect(
      evaluateCartDiscountRules({
        rules: [bulkRule],
        items: [makeItem({ quantity: 5 })],
        isDealer: true,
      }).autoDiscountAmount,
    ).toBe(5);
  });
});

describe("isDealerGroup and resolveUnitPriceForCustomer", () => {
  it("recognizes Dealer and Wholesale customer groups", () => {
    expect(isDealerGroup("Dealer")).toBe(true);
    expect(isDealerGroup("Wholesale")).toBe(true);
    expect(isDealerGroup("Approved Dealer")).toBe(true);
    expect(isDealerGroup("Retail")).toBe(false);
    expect(isDealerGroup(null)).toBe(false);
  });

  it("uses dealer_price for dealer/wholesale customers and retail price otherwise", () => {
    const prod = { price: 15, dealer_price: 12 };
    expect(resolveUnitPriceForCustomer(prod, undefined, true)).toBe(12);
    expect(resolveUnitPriceForCustomer(prod, undefined, false)).toBe(15);
  });
});
