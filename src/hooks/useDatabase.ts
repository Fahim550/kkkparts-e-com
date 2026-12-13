import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { AccountingEngine } from "@/modules/accounting/application/services/accounting.engine";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export { useActiveCategories, useCategories } from "./useCategories";

export type DbProduct = Database["public"]["Tables"]["products"]["Row"] & { product_variations?: any[] };
export type DbProductInsert =
  Database["public"]["Tables"]["products"]["Insert"];
export type DbOrder = Database["public"]["Tables"]["orders"]["Row"];
export type DbOrderInsert = Database["public"]["Tables"]["orders"]["Insert"];
export type DbCoupon = Database["public"]["Tables"]["coupons"]["Row"];
export type DbCouponInsert = Database["public"]["Tables"]["coupons"]["Insert"];
export type DbBanner = Database["public"]["Tables"]["banners"]["Row"];
export type DbBannerInsert = Database["public"]["Tables"]["banners"]["Insert"];
export type DbSettings = Database["public"]["Tables"]["site_settings"]["Row"];

function invalidateAllProductCaches(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["products"] });
  qc.invalidateQueries({ queryKey: ["products", "active"] });
  qc.invalidateQueries({ queryKey: ["products", "templates"] });
  qc.invalidateQueries({ queryKey: ["pos-price-list-items"] });
  qc.invalidateQueries({ queryKey: ["pos-warehouse-stock"] });
}

// ==================== PRODUCTS ====================
export const useProducts = () =>
  useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*, categories(name), brands(name), product_variations(*, stock_balances(*, warehouse_bins(*)))")
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("Error fetching products:", error);
        const { data: fallbackData } = await supabase
          .from("products")
          .select("*")
          .order("created_at", { ascending: false });
        return fallbackData || [];
      }
      return data || [];
    },
  });

export const useActiveProducts = () =>
  useQuery({
    queryKey: ["products", "active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*, categories(name,slug), brands(name), product_variations(*)")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("Error fetching active products:", error);
        const { data: fallbackData } = await supabase
          .from("products")
          .select("*")
          .eq("is_active", true)
          .order("created_at", { ascending: false });
        return fallbackData || [];
      }
      return data || [];
    },
  });

export const useProduct = (id: string) =>
  useQuery({
    queryKey: ["products", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*, categories(name), brands(name), product_variations(*, stock_balances(*, warehouse_bins(*)))")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as DbProduct;
    },
    enabled: !!id,
  });

export const useAddProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (product: DbProductInsert) => {
      const { data, error } = await supabase
        .from("products")
        .insert(product)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidateAllProductCaches(qc);
    },
  });
};

export const useUpdateProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<DbProduct> & { id: string }) => {
      const { data, error } = await supabase
        .from("products")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidateAllProductCaches(qc);
    },
  });
};

export const useDeleteProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidateAllProductCaches(qc);
    },
  });
};

// ==================== ORDERS ====================
export const useOrders = () =>
  useQuery({
    queryKey: ["orders"],
    queryFn: async () => {
      const { data: salesData, error: salesError } = await supabase
        .from("sales_orders")
        .select(`
          *,
          customers(name, contact_email, contact_phone, customer_group),
          sales_order_items(
            *,
            product_variations(sku, products(name))
          )
        `)
        .order("created_at", { ascending: false });

      const { data: posData, error: posError } = await supabase
        .from("pos_receipts")
        .select(`
          *,
          customers(name, contact_email, contact_phone),
          pos_receipt_items(
            *,
            product_variations(sku, products(name))
          )
        `);

      let combined: any[] = [];
      let resolvedSalesData = salesData;

      if (salesError) {
        console.warn("Primary sales_orders query failed, falling back to basic query:", salesError);
        const { data: fallbackSales, error: fallbackErr } = await supabase
          .from("sales_orders")
          .select("*")
          .order("created_at", { ascending: false });

        if (!fallbackErr && fallbackSales) {
          const orderIds = fallbackSales.map((o: any) => o.id).filter(Boolean);
          const { data: fallbackItems } = orderIds.length > 0
            ? await supabase
                .from("sales_order_items")
                .select("*, product_variations(sku, products(name))")
                .in("sales_order_id", orderIds)
            : { data: [] as any[] };

          const itemsByOrder = new Map<string, any[]>();
          (fallbackItems || []).forEach((item: any) => {
            const list = itemsByOrder.get(item.sales_order_id) || [];
            list.push(item);
            itemsByOrder.set(item.sales_order_id, list);
          });

          resolvedSalesData = fallbackSales.map((o: any) => ({
            ...o,
            sales_order_items: itemsByOrder.get(o.id) || [],
          }));
        }
      }

      if (resolvedSalesData) {
        let localCache: Record<string, any> = {};
        try {
          localCache = JSON.parse(localStorage.getItem("salesman_orders_cache") || "{}");
        } catch {}

        const mappedSales = resolvedSalesData.map((o: any) => {
          const cached = localCache[o.so_number];
          const isFld = o.so_number?.startsWith("SO-FLD-");

          return {
            id: o.id,
            order_number: o.so_number,
            customer_id: o.customer_id || cached?.customer_id || null,
            status: (o.status || "pending").toLowerCase(),
            created_at: o.created_at || o.order_date,
            order_date: o.order_date || null,
            updated_at: o.updated_at || o.created_at || o.order_date || null,
            customer_name: o.customers?.name || cached?.customer_name || "Customer",
            customer_email: o.customers?.contact_email || "",
            customer_phone: o.customers?.contact_phone || "",
            customer_group: o.customers?.customer_group || "Customer",
            shipping_address: "",
            notes: (o as any).notes || cached?.notes || "",
            total: o.total_amount,
            total_amount: o.total_amount,
            is_hidden: false,
            type: 'sales_order',
            salesman_id: o.salesman_id || cached?.salesman_id || null,
            salesman_name: o.salesman_name || cached?.salesman_name || null,
            order_source: o.order_source || (isFld ? 'field_marketing' : 'admin'),
            items: o.sales_order_items?.map((i: any) => ({
              id: i.id,
              variation_id: i.variation_id,
              product_variation_id: i.variation_id,
              productName: i.product_variations?.products?.name || i.product_name || i.product_variations?.sku || "Item",
              sku: i.product_variations?.sku || "",
              size: "",
              color: "",
              quantity: Number(i.quantity_ordered || i.quantity || 1),
              price: Number(i.unit_price || 0),
              unit_price: Number(i.unit_price || 0),
              total_price: Number(i.total_price || (Number(i.unit_price || 0) * Number(i.quantity_ordered || i.quantity || 1))),
            })) || []
          };
        });
        combined = [...mappedSales];
      }

      if (!posError && posData) {
        const mappedPos = posData.map((r: any) => ({
          id: r.id,
          order_number: r.receipt_number,
          customer_id: r.customer_id || null,
          status: r.status.toLowerCase(), // "paid", "partial", "unpaid"
          created_at: r.transaction_date,
          customer_name: r.walk_in_customer_name || r.customers?.name || "Walk-in Customer",
          customer_email: r.customers?.contact_email || "",
          customer_phone: r.walk_in_customer_phone || r.customers?.contact_phone || "",
          shipping_address: "POS In-store",
          total: r.total_amount,
          total_amount: r.total_amount,
          is_hidden: false,
          type: 'pos_receipt',
          salesman_id: r.salesman_id || null,
          salesman_name: r.salesman_name || null,
          order_source: 'pos',
          items: r.pos_receipt_items?.map((i: any) => ({
            id: i.id,
            variation_id: i.variation_id,
            product_variation_id: i.variation_id,
            productName: i.product_variations?.products?.name || "Item",
            sku: i.product_variations?.sku || "",
            size: "",
            color: "",
            quantity: Number(i.quantity || 1),
            price: Number(i.unit_price || 0),
            unit_price: Number(i.unit_price || 0),
            total_price: Number(i.total_price || (Number(i.unit_price || 0) * Number(i.quantity || 1))),
          })) || []
        }));
        combined = [...combined, ...mappedPos];
      }

      return combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    },
    refetchInterval: 10000,
  });

export const useCustomerOrders = (email?: string) =>
  useQuery({
    queryKey: ["orders", email],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        if (email) {
          return data.filter(
            (o: any) =>
              (o.customer_email === email || o.email === email) &&
              !o.is_hidden_by_dealer,
          );
        }
        return data.filter((o: any) => !o.is_hidden_by_dealer);
      }

      return [];
    },
  });

export const useAddOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (order: DbOrderInsert) => {
      // 1. Try inserting into 'orders' table first (if table exists)
      const { data: orderData, error: orderErr } = await supabase
        .from("orders")
        .insert(order)
        .select()
        .single();

      if (!orderErr && orderData) return orderData;

      // 2. If 'orders' table does not exist, insert into 'sales_orders' using valid schema columns
      // Resolve a valid customer_id from 'customers' table to satisfy foreign key constraint
      let validCustomerId = (order as any).customer_id;
      if (!validCustomerId) {
        try {
          const { data: existingCust } = await supabase
            .from("customers")
            .select("id")
            .limit(1);

          if (existingCust && existingCust.length > 0) {
            validCustomerId = existingCust[0].id;
          } else {
            const { data: newCust } = await supabase
              .from("customers")
              .insert({
                name: (order as any).customer_name || "Wholesale Dealer",
                contact_email: (order as any).customer_email || "dealer@example.com",
              } as any)
              .select("id")
              .single();
            if (newCust?.id) validCustomerId = newCust.id;
          }
        } catch (cErr) {
          console.warn("Could not resolve customer_id:", cErr);
        }
      }

      // Resolve salesman / staff info
      let salesmanId = (order as any).salesman_id;
      let salesmanName = (order as any).salesman_name;
      let orderSource = (order as any).order_source || "admin";

      if (!salesmanId) {
        try {
          const { data: authData } = await supabase.auth.getUser();
          if (authData?.user) {
            salesmanId = authData.user.id;
            salesmanName =
              authData.user.user_metadata?.full_name ||
              authData.user.email?.split("@")[0] ||
              "Sales Rep";
          }
        } catch {
          // ignore
        }
      }

      const now = new Date();
      const localOrderDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

      const salesOrderPayload: any = {
        so_number: (order as any).order_number || `SO-${Date.now()}`,
        order_date: localOrderDate,
        total_amount: Number((order as any).total || 0),
        status: (order as any).status || "pending",
        customer_id: validCustomerId || "00000000-0000-0000-0000-000000000000",
      };

      if ((order as any).notes !== undefined) salesOrderPayload.notes = (order as any).notes;
      if (salesmanId) salesOrderPayload.salesman_id = salesmanId;
      if (salesmanName) salesOrderPayload.salesman_name = salesmanName;
      if (orderSource) salesOrderPayload.order_source = orderSource;

      let { data, error } = await supabase
        .from("sales_orders")
        .insert(salesOrderPayload)
        .select()
        .single();

      // Graceful fallback if database does not yet have salesman, order_source, or notes columns
      if (
        error &&
        (error.code === "PGRST204" ||
          error.code === "42703" ||
          error.message?.includes("column") ||
          error.message?.includes("salesman") ||
          error.message?.includes("order_source") ||
          error.message?.includes("notes"))
      ) {
        console.warn("Retrying sales_orders insert without missing optional columns:", error.message);
        const msg = (error.message || "").toLowerCase();
        const optionalCols = ["notes", "salesman_id", "salesman_name", "order_source"] as const;
        const mentionedCols = optionalCols.filter((col) => msg.includes(col));

        // Strip only the failing column(s) first so salesman attribution is preserved if only e.g. `notes` is missing
        const colsToStrip = mentionedCols.length > 0 ? mentionedCols : optionalCols;
        for (const col of colsToStrip) {
          delete salesOrderPayload[col];
        }

        const retry = await supabase
          .from("sales_orders")
          .insert(salesOrderPayload)
          .select()
          .single();
        data = retry.data;
        error = retry.error;

        if (
          error &&
          mentionedCols.length > 0 &&
          (error.code === "PGRST204" || error.code === "42703" || error.message?.includes("column"))
        ) {
          for (const col of optionalCols) {
            delete salesOrderPayload[col];
          }
          const finalRetry = await supabase
            .from("sales_orders")
            .insert(salesOrderPayload)
            .select()
            .single();
          data = finalRetry.data;
          error = finalRetry.error;
        }
      }

      let salesOrderData = data;

      if (error) {
        // If select().single() fails due to RLS SELECT restrictions, try insert without select
        const { error: insertOnlyErr } = await supabase
          .from("sales_orders")
          .insert(salesOrderPayload);
        if (insertOnlyErr) throw insertOnlyErr;
        
        // Fetch the inserted order to get its UUID
        const { data: fetchedData } = await supabase
          .from("sales_orders")
          .select("*")
          .eq("so_number", salesOrderPayload.so_number)
          .maybeSingle();
          
        salesOrderData = fetchedData;
      }
      
      const insertedOrderId = salesOrderData?.id;

      // Insert items if they exist
      const orderItems = (order as any).items || [];
      if (orderItems.length > 0 && !insertedOrderId) {
        throw new Error("Order header was created, but order ID could not be resolved to save line items.");
      }
      if (orderItems.length > 0 && insertedOrderId) {
        // We need a uom_id since it's required by the schema
        const { data: uomData } = await supabase.from("units_of_measure").select("id").limit(1).maybeSingle();
        const fallbackUomId = uomData?.id || "3c61d085-0a77-4de3-b396-66e95ee38bc4";

        const itemsToInsert = orderItems.map((item: any) => ({
          sales_order_id: insertedOrderId,
          variation_id: item.product_variation_id,
          quantity_ordered: item.quantity,
          quantity_delivered: item.quantity,
          unit_price: Number(item.unit_price),
          total_price: Number(item.total_price),
          discount_amount: 0,
          uom_id: item.uom_id || fallbackUomId,
        }));
        
        const { error: itemsError } = await supabase
          .from("sales_order_items")
          .insert(itemsToInsert);
          
        if (itemsError) {
          console.error("Failed to insert sales order items:", itemsError);
          throw new Error("Failed to insert items: " + itemsError.message);
        }

        // Inventory Integration: Deduct stock from selected warehouse
        const warehouseId = (order as any).warehouse_id;
        if (warehouseId) {
          try {
            const { InventoryEngine } = await import("@/modules/inventory/application/services/inventory.engine");
            for (const item of orderItems) {
              await InventoryEngine.processMovement({
                variation_id: item.product_variation_id,
                warehouse_id: warehouseId,
                uom_id: item.uom_id || fallbackUomId,
                quantity: -Number(item.quantity),
                reference_type: "sales_order",
                reference_id: insertedOrderId,
                unit_cost: 0,
              });
            }
          } catch (invError: any) {
            console.error("Failed to process inventory movement for sales order item:", invError);
          }
        }
      }

      // Accounting Integration (non-blocking with strict timeout)
      try {
        let receivableAccountId = undefined;
        if (validCustomerId) {
          const { data: customerData } = await supabase
            .from("customers")
            .select("receivable_account_id")
            .eq("id", validCustomerId)
            .single();
          if (customerData?.receivable_account_id) {
            receivableAccountId = customerData.receivable_account_id;
          }
        }

        const paidAmount = Number((order as any).paid_amount || 0);
        if (insertedOrderId) {
          const postPromise = AccountingEngine.postSalesOrder(
            insertedOrderId,
            salesOrderPayload.so_number,
            salesOrderPayload.total_amount,
            paidAmount,
            receivableAccountId
          );
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Accounting post timeout")), 4000)
          );
          await Promise.race([postPromise, timeoutPromise]);
        }
      } catch (accError) {
        console.warn("Accounting post skipped or completed with notice:", accError);
      }

      return salesOrderData || { id: salesOrderPayload.so_number, ...salesOrderPayload };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales_orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["products", "active"] });
      qc.invalidateQueries({ queryKey: ["stock_balances"] });
      qc.invalidateQueries({ queryKey: ["stock-balances"] });
      qc.invalidateQueries({ queryKey: ["fifo_ledgers"] });
      qc.invalidateQueries({ queryKey: ["stock_ledgers"] });
    },
  });
};

export const reverseOrderSideEffects = async (orderId: string) => {
  // 1. Reverse Inventory Stock: Restore products back into the warehouse
  try {
    const { data: previousLedgers } = await supabase
      .from("stock_ledgers")
      .select("*")
      .eq("reference_type", "sales_order")
      .eq("reference_id", orderId);

    if (previousLedgers && previousLedgers.length > 0) {
      const { StockRepository } = await import("@/modules/warehouse/infrastructure/repositories/stock.repository");
      for (const ledger of previousLedgers) {
        const absQty = Math.abs(Number(ledger.quantity));
        const currentBal = await StockRepository.getBalance(
          ledger.warehouse_id,
          ledger.variation_id,
          ledger.bin_id || null,
          null
        );
        const restoredQty = (currentBal ? currentBal.quantity : 0) + absQty;
        await StockRepository.upsertBalance({
          warehouse_id: ledger.warehouse_id,
          variation_id: ledger.variation_id,
          bin_id: ledger.bin_id || null,
          batch_number: null,
          quantity: restoredQty,
        });
      }

      // Restore FIFO cost layers if any were consumed
      const { data: cogsEntries } = await supabase
        .from("cogs_entries")
        .select("*")
        .eq("outbound_reference_type", "sales_order")
        .eq("outbound_reference_id", orderId);

      if (cogsEntries && cogsEntries.length > 0) {
        for (const cogs of cogsEntries) {
          const { data: layer } = await supabase
            .from("fifo_ledgers")
            .select("quantity_remaining")
            .eq("id", cogs.fifo_ledger_id)
            .single();

          if (layer) {
            await supabase
              .from("fifo_ledgers")
              .update({
                quantity_remaining: Number(layer.quantity_remaining) + Number(cogs.quantity_deducted),
              })
              .eq("id", cogs.fifo_ledger_id);
          }
        }
        await supabase
          .from("cogs_entries")
          .delete()
          .eq("outbound_reference_type", "sales_order")
          .eq("outbound_reference_id", orderId);
      }

      // Delete the outbound stock ledger records
      await supabase
        .from("stock_ledgers")
        .delete()
        .eq("reference_type", "sales_order")
        .eq("reference_id", orderId);
    }
  } catch (invRevError) {
    console.error("Failed to restore inventory for sales order:", invRevError);
  }

  // 2. Reverse Accounting: Cancel Customer Due and Sales Revenue
  try {
    const { AccountingEngine } = await import("@/modules/accounting/application/services/accounting.engine");
    await AccountingEngine.reverseSalesOrder(orderId);
  } catch (accRevError) {
    console.error("Failed to reverse accounting for sales order:", accRevError);
  }
};

export const useUpdateOrderStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      // If order is being cancelled, reverse stock and customer due
      if (status.toLowerCase() === "cancelled") {
        await reverseOrderSideEffects(id);
      }

      const { error } = await supabase
        .from("sales_orders")
        .update({ status })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales_orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["products", "active"] });
      qc.invalidateQueries({ queryKey: ["stock_balances"] });
      qc.invalidateQueries({ queryKey: ["stock-balances"] });
      qc.invalidateQueries({ queryKey: ["stock_ledgers"] });
      qc.invalidateQueries({ queryKey: ["fifo_ledgers"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-history"] });
      qc.invalidateQueries({ queryKey: ["customer-dues"] });
      qc.invalidateQueries({ queryKey: ["receivables"] });
    },
  });
};

export interface UpdateOrderItemInput {
  id?: string;
  variation_id?: string;
  product_variation_id?: string;
  product_name?: string;
  productName?: string;
  sku?: string;
  quantity: number;
  unit_price: number;
  price?: number;
  total_price?: number;
  uom_id?: string;
}

export interface UpdateOrderInput {
  id: string;
  total: number;
  customer_id?: string;
  status?: string;
  notes?: string;
  items: UpdateOrderItemInput[];
}

export const useUpdateOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      total,
      notes,
      items,
      customer_id,
      status,
    }: UpdateOrderInput) => {
      // 1. Fetch current order to check ERP lifecycle status constraint
      const { data: currentOrder, error: fetchErr } = await supabase
        .from("sales_orders")
        .select("id, so_number, status, total_amount, customer_id")
        .eq("id", id)
        .single();

      if (fetchErr) throw fetchErr;

      const currentStatus = (currentOrder.status || "").toLowerCase();
      // Real-life ERP rule: only pending or confirmed orders can be modified
      if (["shipped", "delivered", "paid", "cancelled", "void"].includes(currentStatus)) {
        throw new Error(
          `Cannot edit this order: Order status is "${currentOrder.status}". In ERP standards, once an order is shipped, delivered, or finalized, line items are locked to prevent stock and accounting discrepancies.`
        );
      }

      // 2. Update sales_orders header
      const updatePayload: any = {
        total_amount: Number(total),
      };
      if (customer_id) updatePayload.customer_id = customer_id;
      if (status) updatePayload.status = status;
      if (notes !== undefined) updatePayload.notes = notes;

      let { error: updateErr } = await supabase
        .from("sales_orders")
        .update(updatePayload)
        .eq("id", id);

      // Graceful fallback if database schema cache does not yet have 'notes' column
      if (
        updateErr &&
        (updateErr.code === "PGRST204" ||
          updateErr.code === "42703" ||
          updateErr.message?.includes("column") ||
          updateErr.message?.includes("notes"))
      ) {
        console.warn("Retrying sales_orders update without 'notes' column:", updateErr.message);
        delete updatePayload.notes;
        const retry = await supabase
          .from("sales_orders")
          .update(updatePayload)
          .eq("id", id);
        updateErr = retry.error;
      }

      if (updateErr) throw updateErr;

      // 3. Update order line items: delete old items and insert updated items
      if (items && Array.isArray(items)) {
        await supabase
          .from("sales_order_items")
          .delete()
          .eq("sales_order_id", id);

        const { data: uomData } = await supabase
          .from("units_of_measure")
          .select("id")
          .limit(1)
          .maybeSingle();
        const fallbackUomId = uomData?.id || "3c61d085-0a77-4de3-b396-66e95ee38bc4";

        const newItemsToInsert = items.map((item) => {
          const varId = item.variation_id || item.product_variation_id;
          const uPrice = Number(item.unit_price ?? item.price ?? 0);
          const qty = Number(item.quantity || 1);
          return {
            sales_order_id: id,
            variation_id: varId,
            quantity_ordered: qty,
            quantity_delivered: qty,
            unit_price: uPrice,
            total_price: Number(item.total_price ?? (uPrice * qty)),
            discount_amount: 0,
            uom_id: item.uom_id || fallbackUomId,
          };
        });

        if (newItemsToInsert.length > 0) {
          const { error: itemsErr } = await supabase
            .from("sales_order_items")
            .insert(newItemsToInsert);

          if (itemsErr) {
            console.error("Failed to update sales order items:", itemsErr);
            throw itemsErr;
          }
        }
      }

      // 4. Update local cache if order is stored there
      try {
        const cache = JSON.parse(localStorage.getItem("salesman_orders_cache") || "{}");
        const existing = cache[currentOrder.so_number] || {};
        existing.total = total;
        if (customer_id) existing.customer_id = customer_id;
        if (notes !== undefined) existing.notes = notes;
        cache[currentOrder.so_number] = existing;
        localStorage.setItem("salesman_orders_cache", JSON.stringify(cache));
      } catch {}

      return { id, so_number: currentOrder.so_number, total, notes };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales_orders"] });
      qc.invalidateQueries({ queryKey: ["customer-dues"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-history"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
      qc.invalidateQueries({ queryKey: ["receivables"] });
      qc.invalidateQueries({ queryKey: ["products"] });
    },
  });
};

export const useDeleteOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data: orderRow } = await supabase
        .from("sales_orders")
        .select("so_number")
        .eq("id", id)
        .maybeSingle();

      // 1. Revert Inventory stock and Accounting entries
      await reverseOrderSideEffects(id);

      // 2. Clean up order items first to prevent foreign key constraint violations
      const { error: itemsError } = await supabase
        .from("sales_order_items")
        .delete()
        .eq("sales_order_id", id);
        
      if (itemsError) throw itemsError;

      // 3. Delete the sales order
      const { error } = await supabase
        .from("sales_orders")
        .delete()
        .eq("id", id);
        
      if (error) throw error;

      // 4. Remove from local salesman order cache if present
      if (orderRow?.so_number) {
        try {
          const cache = JSON.parse(localStorage.getItem("salesman_orders_cache") || "{}");
          if (cache[orderRow.so_number]) {
            delete cache[orderRow.so_number];
            localStorage.setItem("salesman_orders_cache", JSON.stringify(cache));
          }
        } catch {}
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales_orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["products", "active"] });
      qc.invalidateQueries({ queryKey: ["stock_balances"] });
      qc.invalidateQueries({ queryKey: ["stock-balances"] });
      qc.invalidateQueries({ queryKey: ["stock_ledgers"] });
      qc.invalidateQueries({ queryKey: ["fifo_ledgers"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-history"] });
      qc.invalidateQueries({ queryKey: ["customer-dues"] });
      qc.invalidateQueries({ queryKey: ["receivables"] });
    },
  });
};

export const useDeleteAllSalesmanOrders = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (orders: Array<{ id: string; order_number?: string; type?: string }>) => {
      let deletedCount = 0;

      for (const ord of orders) {
        if (!ord?.id) continue;

        if (ord.type === "pos_receipt") {
          await supabase.from("pos_payments").delete().eq("receipt_id", ord.id);
          await supabase.from("pos_receipt_items").delete().eq("receipt_id", ord.id);
          const { error: posErr } = await supabase.from("pos_receipts").delete().eq("id", ord.id);
          if (posErr) throw posErr;
          deletedCount++;
          continue;
        }

        // 1. Revert Inventory stock, FIFO layers, and Accounting entries
        await reverseOrderSideEffects(ord.id);

        // 2. Delete order line items
        const { error: itemsError } = await supabase
          .from("sales_order_items")
          .delete()
          .eq("sales_order_id", ord.id);
        if (itemsError) throw itemsError;

        // 3. Delete sales order header
        const { error } = await supabase
          .from("sales_orders")
          .delete()
          .eq("id", ord.id);
        if (error) throw error;

        deletedCount++;
      }

      // 4. Clear salesman_orders_cache in localStorage
      try {
        localStorage.removeItem("salesman_orders_cache");
      } catch {}

      return deletedCount;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales_orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["products", "active"] });
      qc.invalidateQueries({ queryKey: ["stock_balances"] });
      qc.invalidateQueries({ queryKey: ["stock-balances"] });
      qc.invalidateQueries({ queryKey: ["stock_ledgers"] });
      qc.invalidateQueries({ queryKey: ["fifo_ledgers"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-history"] });
      qc.invalidateQueries({ queryKey: ["customer-dues"] });
      qc.invalidateQueries({ queryKey: ["receivables"] });
    },
  });
};

export const useDealerDeleteOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      // 1. Revert Inventory stock and Accounting entries
      await reverseOrderSideEffects(id);

      // 2. Clean up order items first to prevent foreign key constraint violations
      const { error: itemsError } = await supabase
        .from("sales_order_items")
        .delete()
        .eq("sales_order_id", id);
        
      if (itemsError) throw itemsError;

      // 3. Delete the sales order
      const { error } = await supabase
        .from("sales_orders")
        .delete()
        .eq("id", id);
        
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales_orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["products", "active"] });
      qc.invalidateQueries({ queryKey: ["stock_balances"] });
      qc.invalidateQueries({ queryKey: ["stock-balances"] });
      qc.invalidateQueries({ queryKey: ["stock_ledgers"] });
      qc.invalidateQueries({ queryKey: ["fifo_ledgers"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-history"] });
      qc.invalidateQueries({ queryKey: ["customer-dues"] });
      qc.invalidateQueries({ queryKey: ["receivables"] });
    },
  });
};
export const useCoupons = () =>
  useQuery({
    queryKey: ["coupons"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as DbCoupon[];
    },
  });

export const useValidateCoupon = (code: string) =>
  useQuery({
    queryKey: ["coupons", code],
    queryFn: async () => {
      if (!code) return null;
      const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .eq("code", code.toUpperCase())
        .single();
      if (error) {
        if (error.code === "PGRST116") return null; // Not found
        throw error;
      }
      return data as DbCoupon;
    },
    enabled: !!code,
  });

export const useAddCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (coupon: DbCouponInsert) => {
      const { data, error } = await supabase
        .from("coupons")
        .insert(coupon)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coupons"] }),
  });
};

export const useUpdateCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<DbCoupon> & { id: string }) => {
      const { error } = await supabase
        .from("coupons")
        .update(updates)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coupons"] }),
  });
};

export const useDeleteCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("coupons").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coupons"] }),
  });
};

// ==================== BANNERS ====================
export const useBanners = () =>
  useQuery({
    queryKey: ["banners"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("banners")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        console.warn("Error fetching banners:", error);
        return [];
      }
      return data as DbBanner[];
    },
  });

export const useActiveBanners = () =>
  useQuery({
    queryKey: ["banners", "active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("banners")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (error) {
        console.warn("Error fetching active banners:", error);
        return [];
      }
      return data as DbBanner[];
    },
  });

export const useAddBanner = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (banner: DbBannerInsert) => {
      const { data, error } = await supabase
        .from("banners")
        .insert(banner)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["banners"] }),
  });
};

export const useUpdateBanner = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<DbBanner> & { id: string }) => {
      const { error } = await supabase
        .from("banners")
        .update(updates)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["banners"] }),
  });
};

export const useDeleteBanner = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("banners").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["banners"] }),
  });
};

// ==================== SETTINGS ====================
export const useSettings = () =>
  useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_settings")
        .select("*")
        .limit(1)
        .single();
      if (error) throw error;
      return data as DbSettings;
    },
  });

export const useUpdateSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (updates: Partial<DbSettings>) => {
      const { data: existing } = await supabase
        .from("site_settings")
        .select("id")
        .limit(1)
        .single();
      if (!existing) throw new Error("No settings row");
      const { error } = await supabase
        .from("site_settings")
        .update(updates)
        .eq("id", existing.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });
};
