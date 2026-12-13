const STORAGE_NOTIFIED_IDS_KEY = "admin_notified_order_ids";
const MAX_STORED_NOTIFIED_IDS = 200;

export interface NotificationOrderLike {
  id: string;
  order_number?: string;
  status?: string;
  created_at?: string;
  customer_group?: string;
  customer_name?: string;
  salesman_name?: string | null;
  order_source?: string | null;
  type?: string;
  total?: number | string;
}

export function isIgnoredNotificationStatus(status?: string): boolean {
  return ["cancelled", "void", "draft"].includes((status || "").toLowerCase());
}

export function isFieldOrderNotification(order: NotificationOrderLike): boolean {
  return (
    order?.order_source === "field_marketing" ||
    Boolean(order?.order_number?.startsWith("SO-FLD-")) ||
    Boolean(order?.salesman_name)
  );
}

/**
 * Reads the set of order IDs already toasted in this browser session so remounts,
 * refetches, and duplicate realtime/polling callbacks never re-notify previous orders.
 */
export function readNotifiedOrderIds(): Set<string> {
  try {
    if (typeof sessionStorage === "undefined") return new Set();
    const raw = sessionStorage.getItem(STORAGE_NOTIFIED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function recordNotifiedOrderId(id: string): void {
  if (!id) return;
  try {
    if (typeof sessionStorage === "undefined") return;
    const current = Array.from(readNotifiedOrderIds());
    if (current.includes(id)) return;
    const next = [...current, id].slice(-MAX_STORED_NOTIFIED_IDS);
    sessionStorage.setItem(STORAGE_NOTIFIED_IDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Compares the latest orders snapshot against previously known order IDs.
 * Seeds the baseline without emitting notifications on initial load.
 */
export function detectNewOrders<T extends NotificationOrderLike>(params: {
  orders: T[];
  knownOrderIds: Set<string> | null;
  isLoading: boolean;
}): { nextKnownIds: Set<string> | null; newOrders: T[] } {
  const { orders, knownOrderIds, isLoading } = params;

  if (knownOrderIds === null) {
    if (isLoading) {
      return { nextKnownIds: null, newOrders: [] };
    }
    return {
      nextKnownIds: new Set(orders.map((o) => o.id).filter(Boolean)),
      newOrders: [],
    };
  }

  const newOrders = orders.filter(
    (o) =>
      Boolean(o?.id) &&
      !knownOrderIds.has(o.id) &&
      !isIgnoredNotificationStatus(o.status)
  );

  const nextKnownIds = new Set(knownOrderIds);
  for (const o of orders) {
    if (o?.id) nextKnownIds.add(o.id);
  }

  return { nextKnownIds, newOrders };
}

export function getUnreadNotificationOrders<T extends NotificationOrderLike>(params: {
  orders: T[];
  readOrderIds: Set<string>;
  lastReadTime: number;
}): T[] {
  const { orders, readOrderIds, lastReadTime } = params;
  return orders.filter((o) => {
    if (!o?.id || readOrderIds.has(o.id)) return false;
    if (isIgnoredNotificationStatus(o.status)) return false;

    const orderTime = new Date(o.created_at || 0).getTime();
    if (isNaN(orderTime) || orderTime <= lastReadTime) return false;

    return true;
  });
}
