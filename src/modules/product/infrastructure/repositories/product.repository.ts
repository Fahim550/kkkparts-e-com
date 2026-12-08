import { supabase } from "@/integrations/supabase/client";
import { extractReferencedTableName } from "@/lib/error-utils";
import {
  finalizeDependencyBreakdown,
  ProductDeleteBlockedError,
  type ProductDependencyBreakdown,
} from "@/lib/product-filters";
import {
  Product,
  CreateProductDTO,
  UpdateProductDTO,
  ProductTemplateWithDetails,
  ProductVariation,
  CreateProductVariationDTO,
  UpdateProductVariationDTO,
} from "../../domain/types";
import { RawStockBalanceRow } from "../../domain/stock-summary";

const VARIATION_REF_TABLES = [
  { table: "sales_order_items", key: "salesOrders" },
  { table: "sales_invoice_items", key: "salesInvoices" },
  { table: "delivery_note_items", key: "deliveryNotes" },
  { table: "purchase_order_items", key: "purchaseOrders" },
  { table: "purchase_receipt_items", key: "purchaseReceipts" },
  { table: "purchase_invoice_items", key: "purchaseInvoices" },
  { table: "pos_receipt_items", key: "posReceipts" },
  { table: "stock_ledgers", key: "stockLedgers" },
  { table: "fifo_ledgers", key: "fifoLedgers" },
  { table: "price_list_items", key: "priceListItems" },
] as const;

type RefCountKey = (typeof VARIATION_REF_TABLES)[number]["key"];

async function inspectVariationIds(
  variationIds: string[],
): Promise<ProductDependencyBreakdown> {
  const counts: Record<RefCountKey, number> = {
    salesOrders: 0,
    salesInvoices: 0,
    deliveryNotes: 0,
    purchaseOrders: 0,
    purchaseReceipts: 0,
    purchaseInvoices: 0,
    posReceipts: 0,
    stockLedgers: 0,
    fifoLedgers: 0,
    priceListItems: 0,
  };

  if (variationIds.length === 0) {
    return finalizeDependencyBreakdown({
      variationIds,
      ...counts,
      stockBalances: 0,
      hasNonZeroStockBalance: false,
      nonZeroStockQty: 0,
    });
  }

  const [refResults, stockBalanceRes] = await Promise.all([
    Promise.all(
      VARIATION_REF_TABLES.map(async ({ table, key }) => {
        const { count, error } = await (supabase as any)
          .from(table)
          .select("id", { count: "exact", head: true })
          .in("variation_id", variationIds);
        return { key, count: error ? 0 : Number(count || 0) };
      }),
    ),
    supabase
      .from("stock_balances")
      .select("id, quantity")
      .in("variation_id", variationIds),
  ]);

  for (const { key, count } of refResults) {
    counts[key] = count;
  }

  const stockRows = (!stockBalanceRes.error && stockBalanceRes.data) || [];
  const hasNonZeroStockBalance = stockRows.some(
    (row) => Math.abs(Number(row.quantity || 0)) > 0.000001,
  );
  const nonZeroStockQty = stockRows.reduce(
    (sum, row) => sum + Number(row.quantity || 0),
    0,
  );

  return finalizeDependencyBreakdown({
    variationIds,
    ...counts,
    stockBalances: stockRows.length,
    hasNonZeroStockBalance,
    nonZeroStockQty,
  });
}

async function cleanupCatalogMetadata(
  breakdown: ProductDependencyBreakdown,
): Promise<void> {
  if (breakdown.variationIds.length === 0) return;

  if (breakdown.priceListItems > 0) {
    const { error } = await supabase
      .from("price_list_items")
      .delete()
      .in("variation_id", breakdown.variationIds);
    if (error) throw error;
  }

  // Only reached when canDelete === true (0 ledger/order history and all stock_balances rows are 0 qty)
  if (breakdown.stockBalances > 0 && !breakdown.hasNonZeroStockBalance) {
    const { error } = await supabase
      .from("stock_balances")
      .delete()
      .in("variation_id", breakdown.variationIds);
    if (error) throw error;
  }
}

function buildForeignKeyBlockedError(
  breakdown: ProductDependencyBreakdown,
  pgError: { message?: string; details?: string },
): ProductDeleteBlockedError {
  const referencedTable = extractReferencedTableName(
    pgError.message,
    pgError.details,
  );
  const fallbackReasons = referencedTable
    ? [`linked records in ${referencedTable}`]
    : ["existing ERP transaction or stock records"];

  return new ProductDeleteBlockedError({
    ...breakdown,
    canDelete: false,
    blockingReasons:
      breakdown.blockingReasons.length > 0
        ? breakdown.blockingReasons
        : fallbackReasons,
  });
}

export class ProductRepository {
  static async getAllTemplates(): Promise<ProductTemplateWithDetails[]> {
    const { data, error } = await supabase
      .from("products")
      .select(
        `
        *,
        brand:brands(*),
        category:categories(*),
        base_uom:units_of_measure(*),
        variations:product_variations(
          id,
          product_id,
          sku,
          barcode,
          weight,
          is_active
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("ProductRepository.getAllTemplates query error, falling back:", error);
      const { data: fallback, error: fbErr } = await supabase
        .from("products")
        .select("*, brand:brands(*), category:categories(*)")
        .order("created_at", { ascending: false });
      if (fbErr) throw fbErr;
      return (fallback || []) as unknown as ProductTemplateWithDetails[];
    }

    // The cast is necessary because Supabase's generated types don't inherently deeply nest properly with all the custom joins,
    // but we know at runtime this matches ProductTemplateWithDetails.
    return (data || []) as unknown as ProductTemplateWithDetails[];
  }

  static async getAllStockBalances(): Promise<RawStockBalanceRow[]> {
    const { data, error } = await supabase
      .from("stock_balances")
      .select("variation_id, warehouse_id, quantity, warehouses(id, name)");

    if (error) {
      console.warn(
        "ProductRepository.getAllStockBalances join query failed, falling back:",
        error,
      );
      const { data: fallback, error: fbErr } = await supabase
        .from("stock_balances")
        .select("variation_id, warehouse_id, quantity");
      if (fbErr) throw fbErr;
      return (fallback || []) as RawStockBalanceRow[];
    }

    return (data || []) as unknown as RawStockBalanceRow[];
  }

  static async getTemplateById(
    id: string,
  ): Promise<ProductTemplateWithDetails | null> {
    const { data, error } = await supabase
      .from("products")
      .select(
        `
        *,
        brand:brands(*),
        category:categories(*),
        base_uom:units_of_measure(*),
        product_attributes(
          *,
          attribute:attributes(*)
        ),
        variations:product_variations(
          *,
          attributes:variation_attributes(
            *,
            attribute_value:attribute_values(
              *,
              attribute:attributes(*)
            )
          )
        )
      `,
      )
      .eq("id", id)
      .single();

    if (error) throw error;
    return data as unknown as ProductTemplateWithDetails;
  }

  static async createTemplate(payload: CreateProductDTO): Promise<Product> {
    const { data, error } = await supabase
      .from("products")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async updateTemplate(payload: UpdateProductDTO): Promise<Product> {
    const { id, ...updateData } = payload;
    const { data, error } = await supabase
      .from("products")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async inspectProductDependencies(
    id: string,
  ): Promise<ProductDependencyBreakdown> {
    const { data: variations, error } = await supabase
      .from("product_variations")
      .select("id")
      .eq("product_id", id);

    if (error) throw error;
    const variationIds = (variations || []).map((v) => v.id);
    return inspectVariationIds(variationIds);
  }

  static async setTemplateActive(
    id: string,
    isActive: boolean,
  ): Promise<Product> {
    const { data, error } = await supabase
      .from("products")
      .update({ is_active: isActive })
      .eq("id", id)
      .select();

    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error(
        "Permission denied: your account does not have database permission to update this product.",
      );
    }

    await supabase
      .from("product_variations")
      .update({ is_active: isActive })
      .eq("product_id", id);

    return data[0];
  }

  static async deleteTemplate(id: string): Promise<void> {
    const breakdown = await this.inspectProductDependencies(id);
    if (!breakdown.canDelete) {
      throw new ProductDeleteBlockedError(breakdown);
    }

    await cleanupCatalogMetadata(breakdown);

    const { data, error } = await supabase
      .from("products")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) {
      if (error.code === "23503") {
        throw buildForeignKeyBlockedError(breakdown, error);
      }
      throw error;
    }

    if (!data || data.length === 0) {
      throw new Error(
        "Permission denied: your account does not have database permission to delete this product. Archive (set Inactive) instead or verify your Admin/Warehouse role.",
      );
    }
  }

  // --- Variations ---

  static async createVariation(
    payload: CreateProductVariationDTO,
  ): Promise<ProductVariation> {
    const { data, error } = await supabase
      .from("product_variations")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async updateVariation(
    payload: UpdateProductVariationDTO,
  ): Promise<ProductVariation> {
    const { id, ...updateData } = payload;
    const { data, error } = await supabase
      .from("product_variations")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async deleteVariation(id: string): Promise<void> {
    const breakdown = await inspectVariationIds([id]);
    if (!breakdown.canDelete) {
      throw new ProductDeleteBlockedError(breakdown);
    }

    await cleanupCatalogMetadata(breakdown);

    const { data, error } = await supabase
      .from("product_variations")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) {
      if (error.code === "23503") {
        throw buildForeignKeyBlockedError(breakdown, error);
      }
      throw error;
    }

    if (!data || data.length === 0) {
      throw new Error(
        "Permission denied: your account does not have database permission to delete this variation.",
      );
    }
  }
}
