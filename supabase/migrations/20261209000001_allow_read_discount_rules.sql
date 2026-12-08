-- Ensure authenticated and public storefront users can read active discount rules and conditions
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'discount_rules') THEN
    DROP POLICY IF EXISTS "Public read discount rules" ON public.discount_rules;
    CREATE POLICY "Public read discount rules" ON public.discount_rules FOR SELECT TO public USING (true);
  END IF;

  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'discount_rule_conditions') THEN
    DROP POLICY IF EXISTS "Public read discount rule conditions" ON public.discount_rule_conditions;
    CREATE POLICY "Public read discount rule conditions" ON public.discount_rule_conditions FOR SELECT TO public USING (true);
  END IF;
END $$;
