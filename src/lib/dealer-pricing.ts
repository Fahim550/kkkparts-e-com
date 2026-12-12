import type { CartItem } from "@/context/CartContext";

export interface DiscountRuleConditionLike {
  condition_type: string;
  condition_value: string;
}

export interface DiscountRuleLike {
  id: string;
  name: string;
  priority?: number;
  discount_type: string;
  discount_value: number;
  valid_from?: string | null;
  valid_to?: string | null;
  is_active?: boolean | null;
  discount_rule_conditions?: DiscountRuleConditionLike[] | null;
}

export interface AppliedDiscountRule {
  id: string;
  name: string;
  amount: number;
}

const DEALER_GROUP_ALIASES = new Set([
  "dealer",
  "wholesale",
  "approved dealer",
  "approved_dealer",
  "partner",
]);

const RETAIL_GROUP_ALIASES = new Set(["retail", "customer", "regular"]);

export function isDealerGroup(customerGroup?: string | null): boolean {
  if (!customerGroup) return false;
  return DEALER_GROUP_ALIASES.has(customerGroup.trim().toLowerCase());
}

export function resolveUnitPriceForCustomer(
  product: any,
  variation: any,
  isDealer: boolean,
): number {
  const dealerPrice =
    product?.dealer_price != null && Number(product.dealer_price) > 0
      ? Number(product.dealer_price)
      : null;
  if (isDealer && dealerPrice != null) {
    return dealerPrice;
  }
  return Number(
    variation?.sell_price || variation?.price || product?.price || 0,
  );
}

/**
 * Returns the effective unit price for a cart item, applying approved-dealer pricing when available.
 */
export function getCartItemUnitPrice(item: CartItem, isDealer: boolean): number {
  if (isDealer && item.product.dealerPrice != null) {
    return Number(item.product.dealerPrice);
  }
  return Number(item.product.price || 0);
}

function matchesCustomerGroup(conditionValue: string, isDealer: boolean): boolean {
  const normalized = conditionValue.trim().toLowerCase();
  if (isDealer) {
    return DEALER_GROUP_ALIASES.has(normalized);
  }
  return RETAIL_GROUP_ALIASES.has(normalized);
}

/**
 * Evaluates active discount rules (e.g. dealer group offers, bulk quantity offers, product offers)
 * against the current cart items and user context.
 */
export function evaluateCartDiscountRules({
  rules,
  items,
  isDealer,
  userId,
  now = new Date(),
}: {
  rules: DiscountRuleLike[];
  items: CartItem[];
  isDealer: boolean;
  userId?: string | null;
  now?: Date;
}): {
  autoDiscountAmount: number;
  appliedRules: AppliedDiscountRule[];
} {
  if (!Array.isArray(rules) || rules.length === 0 || items.length === 0) {
    return { autoDiscountAmount: 0, appliedRules: [] };
  }

  const cartSubtotal = items.reduce(
    (sum, item) => sum + getCartItemUnitPrice(item, isDealer) * item.quantity,
    0,
  );

  if (cartSubtotal <= 0) {
    return { autoDiscountAmount: 0, appliedRules: [] };
  }

  const sortedRules = [...rules].sort(
    (a, b) => Number(b.priority || 0) - Number(a.priority || 0),
  );

  let totalDiscount = 0;
  const appliedRules: AppliedDiscountRule[] = [];

  for (const rule of sortedRules) {
    if (rule.is_active === false) continue;
    if (rule.valid_from && new Date(rule.valid_from) > now) continue;
    if (rule.valid_to && new Date(rule.valid_to) < now) continue;

    const conditions = rule.discount_rule_conditions || [];
    if (conditions.length === 0) continue;

    let applies = true;
    let matchingItems = items;

    for (const cond of conditions) {
      const type = String(cond.condition_type || "").toUpperCase();
      const val = String(cond.condition_value || "");

      if (type === "CUSTOMER") {
        if (!userId || userId !== val) {
          applies = false;
          break;
        }
      } else if (type === "CUSTOMER_GROUP") {
        if (!matchesCustomerGroup(val, isDealer)) {
          applies = false;
          break;
        }
      } else if (type === "PRODUCT") {
        matchingItems = matchingItems.filter(
          (item) => String(item.product.id) === val,
        );
        if (matchingItems.length === 0) {
          applies = false;
          break;
        }
      } else if (type === "MIN_QUANTITY") {
        const totalMatchingQty = matchingItems.reduce(
          (sum, item) => sum + item.quantity,
          0,
        );
        if (totalMatchingQty < Number(val)) {
          applies = false;
          break;
        }
      }
    }

    if (!applies || matchingItems.length === 0) continue;

    const eligibleSubtotal = matchingItems.reduce(
      (sum, item) => sum + getCartItemUnitPrice(item, isDealer) * item.quantity,
      0,
    );

    const remainingSubtotal = Math.max(0, cartSubtotal - totalDiscount);
    if (remainingSubtotal <= 0 || eligibleSubtotal <= 0) break;

    const discountType = String(rule.discount_type || "").toLowerCase();
    const rawValue = Number(rule.discount_value || 0);
    if (rawValue <= 0) continue;

    let ruleDiscount = 0;
    if (discountType === "percentage") {
      ruleDiscount = eligibleSubtotal * (rawValue / 100);
    } else if (discountType === "fixed amount" || discountType === "fixed") {
      ruleDiscount = Math.min(eligibleSubtotal, rawValue);
    }

    ruleDiscount = Math.min(ruleDiscount, remainingSubtotal);
    if (ruleDiscount > 0) {
      totalDiscount += ruleDiscount;
      appliedRules.push({
        id: rule.id,
        name: rule.name,
        amount: ruleDiscount,
      });
    }
  }

  return {
    autoDiscountAmount: Math.min(cartSubtotal, totalDiscount),
    appliedRules,
  };
}
