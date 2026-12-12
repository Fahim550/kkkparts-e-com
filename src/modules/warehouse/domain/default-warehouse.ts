export interface DefaultWarehouseCandidate {
  id: string;
  name?: string | null;
  code?: string | null;
  is_active?: boolean | null;
  created_at?: string | null;
}

const MAIN_WAREHOUSE_PATTERN = /\b(main|primary|default|mdc)\b/i;

/**
 * Resolves the single default warehouse for single-warehouse mode.
 * Prefers active warehouses, then main/primary/default/MDC naming, then oldest created.
 */
export function resolveDefaultWarehouse<T extends DefaultWarehouseCandidate>(
  warehouses: T[] | undefined | null,
): T | null {
  if (!warehouses || warehouses.length === 0) return null;

  const active = warehouses.filter((w) => w.is_active !== false);
  const pool = active.length > 0 ? active : warehouses;

  const preferred = pool.find(
    (w) =>
      MAIN_WAREHOUSE_PATTERN.test(w.code || "") ||
      MAIN_WAREHOUSE_PATTERN.test(w.name || ""),
  );
  if (preferred) return preferred;

  const sorted = [...pool].sort((a, b) => {
    const aTime = a.created_at ? Date.parse(a.created_at) : Number.POSITIVE_INFINITY;
    const bTime = b.created_at ? Date.parse(b.created_at) : Number.POSITIVE_INFINITY;
    if (aTime !== bTime) return aTime - bTime;
    return (a.name || "").localeCompare(b.name || "");
  });

  return sorted[0] || null;
}
