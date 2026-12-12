import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ChevronDown, Warehouse } from "lucide-react";
import {
  getDisplayStockForWarehouse,
  ProductStockSummary,
} from "../../domain/stock-summary";

interface ProductStockCellProps {
  productName: string;
  summary?: ProductStockSummary;
  selectedWarehouseId: string;
  singleWarehouseMode?: boolean;
  isLoading?: boolean;
  isError?: boolean;
}

function getQuantityBadgeClasses(quantity: number): string {
  if (quantity > 0) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
  }
  if (quantity < 0) {
    return "bg-red-100 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800";
  }
  return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

export default function ProductStockCell({
  productName,
  summary,
  selectedWarehouseId,
  singleWarehouseMode = false,
  isLoading,
  isError,
}: ProductStockCellProps) {
  if (isLoading && !summary) {
    return <div className="h-5 w-14 bg-muted/60 rounded-full animate-pulse" />;
  }

  if (isError) {
    return (
      <span className="text-xs text-muted-foreground" title="Failed to load stock">
        —
      </span>
    );
  }

  const displayQty = getDisplayStockForWarehouse(summary, selectedWarehouseId);
  const warehouses = summary?.warehouses || [];
  const variations = summary?.variations || [];
  const hasDetails = singleWarehouseMode
    ? variations.length > 1
    : warehouses.length > 0 || variations.length > 1;
  const visibleWarehouses = warehouses.slice(0, 2);
  const extraWarehouses = warehouses.length - visibleWarehouses.length;

  const badgeEl = (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold tabular-nums ${getQuantityBadgeClasses(displayQty)}`}
    >
      <span>{displayQty}</span>
      {hasDetails && <ChevronDown className="w-3 h-3 opacity-70" />}
    </span>
  );

  return (
    <div className="space-y-1">
      {hasDetails ? (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center text-left hover:opacity-85 transition-opacity focus:outline-none"
              title="Click to view warehouse & variation stock breakdown"
            >
              {badgeEl}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 p-3">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 border-b pb-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{productName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Stock Breakdown
                  </p>
                </div>
                <Badge variant="outline" className="shrink-0 tabular-nums">
                  Total: {summary?.totalQuantity ?? 0}
                </Badge>
              </div>

              {!singleWarehouseMode && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Warehouse className="w-3 h-3" /> By Warehouse
                  </p>
                  {warehouses.length > 0 ? (
                    <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                      {warehouses.map((wh) => (
                        <div
                          key={wh.warehouseId}
                          className="flex items-center justify-between text-xs py-0.5"
                        >
                          <span className="text-muted-foreground truncate pr-2">
                            {wh.warehouseName}
                          </span>
                          <span
                            className={`font-semibold tabular-nums ${
                              wh.quantity < 0
                                ? "text-red-600"
                                : wh.quantity > 0
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {wh.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No warehouse stock records yet.
                    </p>
                  )}
                </div>
              )}

              {variations.length > 1 && (
                <div className={singleWarehouseMode ? "space-y-1.5" : "space-y-1.5 border-t pt-2"}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    By Variant SKU ({variations.length})
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {variations.map((v) => (
                      <div
                        key={v.variationId}
                        className="rounded border bg-muted/30 px-2 py-1 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] font-medium truncate pr-2">
                            {v.sku}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {v.totalQuantity}
                          </span>
                        </div>
                        {!singleWarehouseMode && v.warehouses.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {v.warehouses.map((wh) => (
                              <span
                                key={wh.warehouseId}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-background border text-muted-foreground"
                              >
                                {wh.warehouseName}:{" "}
                                <strong className="text-foreground">
                                  {wh.quantity}
                                </strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </PopoverContent>
        </Popover>
      ) : (
        badgeEl
      )}

      {!singleWarehouseMode && selectedWarehouseId === "all" && visibleWarehouses.length > 0 && (
        <div className="flex flex-wrap gap-1 max-w-[200px]">
          {visibleWarehouses.map((wh) => (
            <Badge
              key={wh.warehouseId}
              variant="secondary"
              className="text-[10px] font-normal px-1.5 py-0 h-4"
            >
              {wh.warehouseName}:{" "}
              <strong className="ml-0.5 tabular-nums">{wh.quantity}</strong>
            </Badge>
          ))}
          {extraWarehouses > 0 && (
            <span className="text-[10px] text-muted-foreground self-center">
              +{extraWarehouses} more
            </span>
          )}
        </div>
      )}
    </div>
  );
}
