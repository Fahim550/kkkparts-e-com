-- Smart Product Delete & ERP Catalog RLS Alignment
-- 1. Allow price_list_items to cascade when deleting an unused product/variation
--    (Keeps transactional tables like orders, invoices, POS receipts, stock_ledgers,
--     stock_balances, and fifo_ledgers as ON DELETE RESTRICT for ERP integrity.)
ALTER TABLE public.price_list_items
  DROP CONSTRAINT IF EXISTS price_list_items_variation_id_fkey;

ALTER TABLE public.price_list_items
  ADD CONSTRAINT price_list_items_variation_id_fkey
  FOREIGN KEY (variation_id)
  REFERENCES public.product_variations(id)
  ON DELETE CASCADE;

-- 2. Ensure Admin and WarehouseManager ERP roles can manage/archive/delete catalog items
DO $$
DECLARE
    tbl_name text;
BEGIN
    FOR tbl_name IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
        AND tablename IN (
            'products',
            'product_attributes',
            'product_variations',
            'variation_attributes',
            'price_list_items',
            'stock_balances'
        )
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Catalog Staff Manage Access" ON public.%I;', tbl_name);
        EXECUTE format(
            'CREATE POLICY "Catalog Staff Manage Access" ON public.%I FOR ALL TO authenticated USING (public.has_role(''Admin'') OR public.has_role(''WarehouseManager'')) WITH CHECK (public.has_role(''Admin'') OR public.has_role(''WarehouseManager''));',
            tbl_name
        );
    END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
