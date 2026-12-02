BEGIN;

-- The application accesses these tables through server-side Prisma as the owner.
-- Neither Supabase API role needs direct access, including to legacy tables.
SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
  table_name text;
  api_role name;
BEGIN
  FOR table_name IN
    SELECT c.relname
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND c.relname IN (
        'admin_sessions', 'admins', 'application_status_histories', 'articles',
        'company_invoice_items', 'company_invoices', 'company_settings',
        'customer_invoice_items', 'customer_invoices', 'customers',
        'deposit_history', 'deposit_requests', 'diagnosis_requests', 'fee_plans',
        'inquiries', 'order_photos', 'orders', 'partner_application_prefectures',
        'partner_applications', 'partner_details', 'partner_prefectures',
        'partners', 'quotations', 'referrals', 'system_settings'
      )
    ORDER BY c.relname
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', table_name);
    FOR api_role IN SELECT rolname FROM pg_catalog.pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, api_role);
    END LOOP;
  END LOOP;
END;
$$;

COMMIT;
