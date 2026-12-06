export interface ProductDependencyBreakdown {
  canDelete: boolean;
  variationIds: string[];
  salesOrders: number;
  salesInvoices: number;
  deliveryNotes: number;
  purchaseOrders: number;
  purchaseReceipts: number;
  purchaseInvoices: number;
  posReceipts: number;
  stockLedgers: number;
  stockBalances: number;
  hasNonZeroStockBalance: boolean;
  nonZeroStockQty: number;
  fifoLedgers: number;
  priceListItems: number;
  blockingReasons: string[];
}

export class ProductDeleteBlockedError extends Error {
  readonly breakdown: ProductDependencyBreakdown;

  constructor(breakdown: ProductDependencyBreakdown, customMessage?: string) {
    const reasonsText =
      breakdown.blockingReasons.length > 0
        ? breakdown.blockingReasons.join(", ")
        : "existing ERP transactions or stock records";
    super(
      customMessage ||
        `This product cannot be deleted because it has ${reasonsText}. Archive it instead to keep your order and stock history intact.`
    );
    this.name = "ProductDeleteBlockedError";
    this.breakdown = breakdown;
  }
}

export type ArchiveFilterTab = "active" | "archived" | "all";

/**
 * Returns only active records (`is_active !== false`).
 * Treats null/undefined as active for backwards compatibility with legacy rows.
 */
export function filterActiveProducts<T extends { is_active?: boolean | null }>(
  items: T[] | null | undefined
): T[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => item?.is_active !== false);
}

/**
 * Filters a product list according to an Admin Active / Archived / All tab.
 */
export function filterByArchiveStatus<T extends { is_active?: boolean | null }>(
  items: T[] | null | undefined,
  tab: ArchiveFilterTab
): T[] {
  if (!Array.isArray(items)) return [];
  if (tab === "active") return filterActiveProducts(items);
  if (tab === "archived") return items.filter((item) => item?.is_active === false);
  return items;
}

export interface ProductTimestampSortable {
  created_at?: string | null;
  createdAt?: string | null;
}

/**
 * Parses `created_at` or `createdAt` safely into epoch milliseconds for sorting.
 */
export function getProductCreatedAtMs(
  item: ProductTimestampSortable | null | undefined,
): number {
  const raw = item?.created_at ?? item?.createdAt;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Returns a cloned list ordered strictly newest-first (`created_at DESC`).
 */
export function sortProductsNewestFirst<T extends ProductTimestampSortable>(
  items: T[] | null | undefined,
): T[] {
  if (!Array.isArray(items)) return [];
  return [...items].sort(
    (a, b) => getProductCreatedAtMs(b) - getProductCreatedAtMs(a),
  );
}

/**
 * Builds the storefront "New Additions / Latest Stock" sequence:
 * items flagged as New Arrivals (`is_new` / `isNew`) appear first newest-to-oldest,
 * followed by remaining latest products sorted newest-to-oldest.
 */
export function selectNewAdditionsProducts<
  T extends ProductTimestampSortable & {
    is_new?: boolean | null;
    isNew?: boolean | null;
  },
>(items: T[] | null | undefined): T[] {
  const newestFirst = sortProductsNewestFirst(items);
  const flaggedNew: T[] = [];
  const rest: T[] = [];

  for (const item of newestFirst) {
    if (item?.is_new || item?.isNew) {
      flaggedNew.push(item);
    } else {
      rest.push(item);
    }
  }

  return [...flaggedNew, ...rest];
}

const TRANSACTIONAL_REASON_LABELS: {
  key: keyof Pick<
    ProductDependencyBreakdown,
    | "salesOrders"
    | "salesInvoices"
    | "deliveryNotes"
    | "purchaseOrders"
    | "purchaseReceipts"
    | "purchaseInvoices"
    | "posReceipts"
    | "stockLedgers"
    | "fifoLedgers"
  >;
  label: string;
}[] = [
  { key: "salesOrders", label: "Sales Order item(s)" },
  { key: "salesInvoices", label: "Sales Invoice item(s)" },
  { key: "deliveryNotes", label: "Delivery Note item(s)" },
  { key: "purchaseOrders", label: "Purchase Order item(s)" },
  { key: "purchaseReceipts", label: "Purchase Receipt item(s)" },
  { key: "purchaseInvoices", label: "Purchase Invoice item(s)" },
  { key: "posReceipts", label: "POS Receipt item(s)" },
  { key: "stockLedgers", label: "Stock Ledger movement(s)" },
  { key: "fifoLedgers", label: "FIFO Cost Valuation layer(s)" },
];

/**
 * Computes human-readable blocking reasons and whether a product can be hard-deleted.
 * Catalog-only metadata (like `price_list_items` or empty 0-qty `stock_balances` with no ledger history)
 * is cleaned up during Smart Delete and does not block deletion on its own.
 */
export function finalizeDependencyBreakdown(
  partial: Omit<ProductDependencyBreakdown, "canDelete" | "blockingReasons">
): ProductDependencyBreakdown {
  const blockingReasons: string[] = [];

  for (const { key, label } of TRANSACTIONAL_REASON_LABELS) {
    const count = Number(partial[key] || 0);
    if (count > 0) {
      blockingReasons.push(`${count} ${label}`);
    }
  }

  if (partial.stockBalances > 0) {
    const hasHistoryOrQty =
      partial.hasNonZeroStockBalance ||
      Math.abs(partial.nonZeroStockQty) > 0.000001 ||
      partial.stockLedgers > 0 ||
      partial.fifoLedgers > 0;
    if (hasHistoryOrQty) {
      blockingReasons.push(
        `Warehouse Stock Balance (${Number(partial.nonZeroStockQty.toFixed(3))} qty across ${partial.stockBalances} record(s))`
      );
    }
  }

  return {
    ...partial,
    canDelete: blockingReasons.length === 0,
    blockingReasons,
  };
}
