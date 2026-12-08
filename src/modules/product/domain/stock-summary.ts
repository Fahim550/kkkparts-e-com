export interface RawStockBalanceRow {
  variation_id: string;
  warehouse_id: string;
  quantity: number | string | null;
  warehouses?:
    | { id?: string; name?: string | null }
    | { id?: string; name?: string | null }[]
    | null;
}

export interface WarehouseRef {
  id: string;
  name: string;
}

export interface WarehouseStockBreakdown {
  warehouseId: string;
  warehouseName: string;
  quantity: number;
}

export interface VariationStockBreakdown {
  variationId: string;
  sku: string;
  totalQuantity: number;
  warehouses: WarehouseStockBreakdown[];
}

export interface ProductStockSummary {
  totalQuantity: number;
  warehouses: WarehouseStockBreakdown[];
  variations: VariationStockBreakdown[];
}

export type StockFilterMode = "all" | "in_stock" | "out_of_stock" | "negative";

interface ProductLike {
  id: string;
  variations?: { id: string; sku?: string | null }[] | null;
}

function extractWarehouseInfo(row: RawStockBalanceRow): {
  id: string;
  name?: string;
} {
  const joined = Array.isArray(row.warehouses)
    ? row.warehouses[0]
    : row.warehouses;
  const id = row.warehouse_id || joined?.id || "unknown";
  const name = joined?.name?.trim() || undefined;
  return { id, name };
}

function sortWarehouses(
  items: WarehouseStockBreakdown[],
  warehouseOrder: Map<string, number>,
): WarehouseStockBreakdown[] {
  return [...items].sort((a, b) => {
    const orderA = warehouseOrder.get(a.warehouseId);
    const orderB = warehouseOrder.get(b.warehouseId);
    if (orderA !== undefined && orderB !== undefined) return orderA - orderB;
    if (orderA !== undefined) return -1;
    if (orderB !== undefined) return 1;
    return a.warehouseName.localeCompare(b.warehouseName);
  });
}

/**
 * Aggregates raw `stock_balances` rows (which are keyed by variation, warehouse, bin, and batch)
 * into per-product totals, warehouse-wise totals, and per-variation breakdowns.
 */
export function buildProductStockMap(
  products: ProductLike[] | undefined,
  stockRows: RawStockBalanceRow[] | undefined,
  warehouses: WarehouseRef[] | undefined = [],
): Map<string, ProductStockSummary> {
  const result = new Map<string, ProductStockSummary>();
  if (!products || products.length === 0) return result;

  const warehouseNames = new Map<string, string>();
  const warehouseOrder = new Map<string, number>();
  (warehouses || []).forEach((wh, index) => {
    warehouseNames.set(wh.id, wh.name);
    warehouseOrder.set(wh.id, index);
  });

  const rowsByVariation = new Map<string, RawStockBalanceRow[]>();
  for (const row of stockRows || []) {
    if (!row.variation_id) continue;
    const info = extractWarehouseInfo(row);
    if (info.name && !warehouseNames.has(info.id)) {
      warehouseNames.set(info.id, info.name);
    }
    const list = rowsByVariation.get(row.variation_id);
    if (list) {
      list.push(row);
    } else {
      rowsByVariation.set(row.variation_id, [row]);
    }
  }

  for (const product of products) {
    const productWarehouseTotals = new Map<string, WarehouseStockBreakdown>();
    const variationBreakdowns: VariationStockBreakdown[] = [];
    let totalQuantity = 0;

    for (const variation of product.variations || []) {
      const varRows = rowsByVariation.get(variation.id) || [];
      const varWarehouseTotals = new Map<string, WarehouseStockBreakdown>();
      let varTotal = 0;

      for (const row of varRows) {
        const qty = Number(row.quantity || 0);
        if (Number.isNaN(qty)) continue;

        const { id: whId, name: joinedName } = extractWarehouseInfo(row);
        const whName =
          warehouseNames.get(whId) || joinedName || "Main Warehouse";

        varTotal += qty;
        totalQuantity += qty;

        const existingVarWh = varWarehouseTotals.get(whId);
        if (existingVarWh) {
          existingVarWh.quantity += qty;
        } else {
          varWarehouseTotals.set(whId, {
            warehouseId: whId,
            warehouseName: whName,
            quantity: qty,
          });
        }

        const existingProdWh = productWarehouseTotals.get(whId);
        if (existingProdWh) {
          existingProdWh.quantity += qty;
        } else {
          productWarehouseTotals.set(whId, {
            warehouseId: whId,
            warehouseName: whName,
            quantity: qty,
          });
        }
      }

      variationBreakdowns.push({
        variationId: variation.id,
        sku: variation.sku || "—",
        totalQuantity: varTotal,
        warehouses: sortWarehouses(
          Array.from(varWarehouseTotals.values()),
          warehouseOrder,
        ),
      });
    }

    result.set(product.id, {
      totalQuantity,
      warehouses: sortWarehouses(
        Array.from(productWarehouseTotals.values()),
        warehouseOrder,
      ),
      variations: variationBreakdowns,
    });
  }

  return result;
}

export function getDisplayStockForWarehouse(
  summary: ProductStockSummary | undefined,
  selectedWarehouseId: string,
): number {
  if (!summary) return 0;
  if (!selectedWarehouseId || selectedWarehouseId === "all") {
    return summary.totalQuantity;
  }
  const match = summary.warehouses.find(
    (wh) => wh.warehouseId === selectedWarehouseId,
  );
  return match ? match.quantity : 0;
}

export function matchesStockFilter(
  quantity: number,
  mode: StockFilterMode,
): boolean {
  switch (mode) {
    case "in_stock":
      return quantity > 0;
    case "out_of_stock":
      return quantity === 0;
    case "negative":
      return quantity < 0;
    case "all":
    default:
      return true;
  }
}
