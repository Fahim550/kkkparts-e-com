export interface SalesmanIdentity {
  id?: string | null;
  name?: string | null;
  aliases?: Array<string | null | undefined>;
}

export interface SalesmanOrderCacheEntry {
  salesman_id?: string | null;
  salesman_name?: string | null;
  customer_id?: string | null;
}

export function normalizeSalesmanName(name?: string | null): string {
  return (name || "").toLowerCase().trim();
}

export function resolveSalesmanIdentity(user: any): SalesmanIdentity {
  return {
    id: user?.id || null,
    name: user?.user_metadata?.full_name || user?.email?.split("@")[0] || "",
  };
}

export function isFieldMarketingOrder(order: any): boolean {
  return (
    order?.order_source === "field_marketing" ||
    Boolean(order?.order_number?.startsWith("SO-FLD-"))
  );
}

export function readSalesmanOrdersCache(): Record<string, SalesmanOrderCacheEntry> {
  try {
    if (typeof localStorage === "undefined") return {};
    return JSON.parse(localStorage.getItem("salesman_orders_cache") || "{}");
  } catch {
    return {};
  }
}

function getNormalizedNames(identity: SalesmanIdentity): Set<string> {
  const names = new Set<string>();
  const primary = normalizeSalesmanName(identity.name);
  if (primary) names.add(primary);
  for (const alias of identity.aliases || []) {
    const norm = normalizeSalesmanName(alias);
    if (norm) names.add(norm);
  }
  return names;
}

/**
 * Checks whether a record (order, customer, or cache entry) belongs to the given salesman.
 * When `salesman_id` is present on the record, ownership is strictly determined by ID so
 * that another salesman's record is never matched by name or customer fallback.
 */
export function isSameSalesman(
  entity: { salesman_id?: string | null; salesman_name?: string | null } | null | undefined,
  identity: SalesmanIdentity
): boolean {
  if (!entity) return false;
  const repId = identity.id || "";
  const repNames = getNormalizedNames(identity);

  if (entity.salesman_id) {
    return Boolean(repId) && entity.salesman_id === repId;
  }

  if (entity.salesman_name) {
    return repNames.has(normalizeSalesmanName(entity.salesman_name));
  }

  return false;
}

function isAssignedToAnotherSalesman(
  entity: { salesman_id?: string | null; salesman_name?: string | null } | null | undefined,
  identity: SalesmanIdentity
): boolean {
  if (!entity) return false;
  const repId = identity.id || "";
  const repNames = getNormalizedNames(identity);

  if (entity.salesman_id) {
    return Boolean(repId) ? entity.salesman_id !== repId : true;
  }

  if (entity.salesman_name) {
    const entityName = normalizeSalesmanName(entity.salesman_name);
    return repNames.size > 0 ? !repNames.has(entityName) : Boolean(entityName);
  }

  return false;
}

/**
 * Resolves customer IDs that belong to this salesman's portfolio.
 * Only includes customers explicitly assigned to the salesman or touched by orders /
 * cache entries owned by this salesman.
 */
export function getSalesmanCustomerIds(params: {
  identity: SalesmanIdentity;
  customers?: any[];
  orders?: any[];
  cache?: Record<string, SalesmanOrderCacheEntry>;
}): Set<string> {
  const { identity, customers = [], orders = [] } = params;
  const cache = params.cache ?? readSalesmanOrdersCache();
  const ids = new Set<string>();

  const customerById = new Map<string, any>();
  for (const c of customers) {
    if (c?.id) customerById.set(c.id, c);
  }

  // 1. Direct assignment on customers table
  for (const c of customers) {
    if (c?.id && isSameSalesman(c, identity)) {
      ids.add(c.id);
    }
  }

  // 2. Customers touched by orders belonging directly to this salesman
  for (const o of orders) {
    if (o?.customer_id && isSameSalesman(o, identity)) {
      const cust = customerById.get(o.customer_id);
      if (!isAssignedToAnotherSalesman(cust, identity)) {
        ids.add(o.customer_id);
      }
    }
  }

  // 3. Customers from local cache entries belonging strictly to this salesman
  for (const entry of Object.values(cache)) {
    if (entry?.customer_id && isSameSalesman(entry, identity)) {
      const cust = customerById.get(entry.customer_id);
      if (!isAssignedToAnotherSalesman(cust, identity)) {
        ids.add(entry.customer_id);
      }
    }
  }

  return ids;
}

/**
 * Determines whether a field marketing order belongs strictly to the given salesman.
 * Prevents one salesman's order from leaking into another salesman's view via shared
 * customers, missing salesman_id, or shared browser localStorage cache.
 */
export function isSalesmanFieldOrder(params: {
  order: any;
  identity: SalesmanIdentity;
  customers?: any[];
}): boolean {
  const { order, identity, customers = [] } = params;
  if (!isFieldMarketingOrder(order)) return false;

  // If the order carries any salesman attribution, match strictly against it
  if (order?.salesman_id || order?.salesman_name) {
    return isSameSalesman(order, identity);
  }

  // Legacy unassigned order (neither salesman_id nor salesman_name):
  // attribute only if its customer is explicitly assigned to this salesman
  if (order?.customer_id) {
    const cust = customers.find((c: any) => c?.id === order.customer_id);
    return isSameSalesman(cust, identity);
  }

  return false;
}
