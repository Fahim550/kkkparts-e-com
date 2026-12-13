-- Migration: Allow authenticated users to read their own erp_user_roles
-- and provide an Admin-only RPC to atomically update erp_user_roles + auth.users metadata.

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'erp_user_roles') THEN
    DROP POLICY IF EXISTS "Users can read own roles" ON public.erp_user_roles;
    CREATE POLICY "Users can read own roles" ON public.erp_user_roles
      FOR SELECT
      USING (user_id = auth.uid());
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_update_staff_role(
  p_user_id uuid,
  p_role_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role_name text;
BEGIN
  IF NOT public.has_role('Admin') THEN
    RAISE EXCEPTION 'Only administrators can update staff roles';
  END IF;

  SELECT name INTO v_role_name
  FROM public.erp_roles
  WHERE id = p_role_id
  LIMIT 1;

  IF v_role_name IS NULL THEN
    RAISE EXCEPTION 'Target role not found';
  END IF;

  DELETE FROM public.erp_user_roles WHERE user_id = p_user_id;
  INSERT INTO public.erp_user_roles (user_id, role_id)
  VALUES (p_user_id, p_role_id)
  ON CONFLICT DO NOTHING;

  UPDATE auth.users
  SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object(
        'role', CASE WHEN LOWER(v_role_name) = 'sales' THEN 'salesman' ELSE LOWER(v_role_name) END
      ),
      updated_at = now()
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'user_id', p_user_id,
    'role_id', p_role_id,
    'role_name', v_role_name
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_staff_role(uuid, uuid) TO authenticated;
