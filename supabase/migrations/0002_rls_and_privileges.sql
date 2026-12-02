-- 0002_rls_and_privileges.sql
-- Row-Level Security, Column Privileges, and Immutability Grants

-- Auth helper functions (fixed search_path)
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true AND role = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_salesman()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true AND role = 'salesman'
  );
$$;

-- Enable RLS on ALL tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.construction_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.architects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_architects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expected_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_opening_balance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_leaves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_issues ENABLE ROW LEVEL SECURITY;

-- =========================================================================
-- COLUMN PRIVILEGES & WRITE RESTRICTIONS
-- =========================================================================

-- 1. sites: Salesman cannot update status, assigned_to, milestones, last_completed_visit_date, site_code, remove_reason, lost_competitor_brand directly.
REVOKE INSERT, UPDATE, DELETE ON public.sites FROM authenticated, anon;
GRANT SELECT ON public.sites TO authenticated;
GRANT UPDATE (
  name,
  name_source,
  is_name_temporary,
  location,
  landmark,
  construction_stage_id,
  follow_up_interval_days,
  remarks,
  photo_url
) ON public.sites TO authenticated;

-- 2. architects: Salesman cannot update priority, assigned_to, relationship_status, last_completed_visit_date directly.
REVOKE INSERT, UPDATE, DELETE ON public.architects FROM authenticated, anon;
GRANT SELECT ON public.architects TO authenticated;
GRANT UPDATE (
  name,
  type,
  phone,
  area,
  visit_with,
  remarks
) ON public.architects TO authenticated;

-- 3. follow_ups, visits, calls, meetings: RPC-only writes
REVOKE INSERT, UPDATE, DELETE ON public.follow_ups FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.visits FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.calls FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.meetings FROM authenticated, anon;
GRANT SELECT ON public.follow_ups, public.visits, public.calls, public.meetings TO authenticated;

-- 4. orders: RPC-only writes
REVOKE INSERT, UPDATE, DELETE ON public.orders FROM authenticated, anon;
GRANT SELECT ON public.orders TO authenticated;

-- 5. fuel_entries: RPC-only writes (rate and amount computed server-side)
REVOKE INSERT, UPDATE, DELETE ON public.fuel_entries FROM authenticated, anon;
GRANT SELECT ON public.fuel_entries TO authenticated;

-- 6. activity_log: Append-only; block UPDATE, DELETE, TRUNCATE for ALL roles including service_role
REVOKE ALL ON public.activity_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.activity_log TO authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON public.activity_log FROM service_role;
  END IF;
END $$;

-- 7. calendar_connections: Never readable or writable by clients
REVOKE ALL ON public.calendar_connections FROM PUBLIC, anon, authenticated;

-- 8. Explicit table grants for RLS-protected tables (defense-in-depth, self-contained outside Supabase defaults)
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.construction_stages, public.holidays, public.app_settings, public.fuel_rates TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.site_contacts, public.site_architects, public.expected_orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fuel_opening_balance, public.fuel_payments, public.user_leaves, public.import_batches, public.data_issues TO authenticated;
GRANT SELECT ON public.calendar_jobs TO authenticated;

-- =========================================================================
-- RLS POLICIES
-- =========================================================================

-- profiles
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (id = auth.uid() AND is_active = true));

CREATE POLICY profiles_owner_insert ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_owner());

CREATE POLICY profiles_owner_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- Reference / settings tables
CREATE POLICY stages_select ON public.construction_stages FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY stages_owner_all ON public.construction_stages FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY holidays_select ON public.holidays FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY holidays_owner_all ON public.holidays FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY settings_select ON public.app_settings FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY settings_owner_all ON public.app_settings FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY fuel_rates_select ON public.fuel_rates FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY fuel_rates_owner_all ON public.fuel_rates FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- sites
CREATE POLICY sites_select ON public.sites
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND assigned_to = auth.uid()));

CREATE POLICY sites_update_allowed_cols ON public.sites
  FOR UPDATE TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND assigned_to = auth.uid()))
  WITH CHECK (public.is_owner() OR (public.is_salesman() AND assigned_to = auth.uid()));

-- site_contacts
CREATE POLICY site_contacts_select ON public.site_contacts
  FOR SELECT TO authenticated
  USING (
    public.is_owner() OR (
      public.is_salesman() AND EXISTS (
        SELECT 1 FROM public.sites s WHERE s.id = site_id AND s.assigned_to = auth.uid()
      )
    )
  );

CREATE POLICY site_contacts_insert ON public.site_contacts
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_owner() OR (
      public.is_salesman() AND EXISTS (
        SELECT 1 FROM public.sites s WHERE s.id = site_id AND s.assigned_to = auth.uid()
      )
    )
  );

CREATE POLICY site_contacts_update ON public.site_contacts
  FOR UPDATE TO authenticated
  USING (
    public.is_owner() OR (
      public.is_salesman() AND EXISTS (
        SELECT 1 FROM public.sites s WHERE s.id = site_id AND s.assigned_to = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_owner() OR (
      public.is_salesman() AND EXISTS (
        SELECT 1 FROM public.sites s WHERE s.id = site_id AND s.assigned_to = auth.uid()
      )
    )
  );

-- architects
CREATE POLICY architects_select ON public.architects
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND assigned_to = auth.uid()));

CREATE POLICY architects_update_allowed_cols ON public.architects
  FOR UPDATE TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND assigned_to = auth.uid()))
  WITH CHECK (public.is_owner() OR (public.is_salesman() AND assigned_to = auth.uid()));

-- site_architects
CREATE POLICY site_architects_select ON public.site_architects
  FOR SELECT TO authenticated
  USING (
    public.is_owner() OR (
      public.is_salesman() AND EXISTS (
        SELECT 1 FROM public.sites s WHERE s.id = site_id AND s.assigned_to = auth.uid()
      )
    )
  );

-- visits, calls, meetings, follow_ups, orders (SELECT policies; writes via RPCs)
CREATE POLICY visits_select ON public.visits
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND salesman_id = auth.uid()));

CREATE POLICY calls_select ON public.calls
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND salesman_id = auth.uid()));

CREATE POLICY meetings_select ON public.meetings
  FOR SELECT TO authenticated
  USING (
    public.is_owner() OR (
      public.is_salesman() AND (
        visited_by = auth.uid() OR EXISTS (
          SELECT 1 FROM public.architects a WHERE a.id = architect_id AND a.assigned_to = auth.uid()
        )
      )
    )
  );

CREATE POLICY follow_ups_select ON public.follow_ups
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND assigned_to = auth.uid()));

CREATE POLICY orders_select ON public.orders
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND salesman_id = auth.uid()));

-- expected_orders
CREATE POLICY expected_orders_select ON public.expected_orders
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND salesman_id = auth.uid()));

CREATE POLICY expected_orders_insert ON public.expected_orders
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_owner() OR (
      public.is_salesman() AND salesman_id = auth.uid() AND EXISTS (
        SELECT 1 FROM public.sites s WHERE s.id = site_id AND s.assigned_to = auth.uid()
      )
    )
  );

-- activity_log
CREATE POLICY activity_log_select ON public.activity_log
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND (salesman_id = auth.uid() OR actor_id = auth.uid())));

-- fuel
CREATE POLICY fuel_entries_select ON public.fuel_entries
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND salesman_id = auth.uid()));

CREATE POLICY fuel_opening_select ON public.fuel_opening_balance
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND salesman_id = auth.uid()));
CREATE POLICY fuel_opening_owner_all ON public.fuel_opening_balance
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY fuel_payments_select ON public.fuel_payments
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND salesman_id = auth.uid()));
CREATE POLICY fuel_payments_owner_all ON public.fuel_payments
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- user_leaves
CREATE POLICY user_leaves_select ON public.user_leaves
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND user_id = auth.uid()));
CREATE POLICY user_leaves_owner_all ON public.user_leaves
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- calendar_jobs
CREATE POLICY calendar_jobs_select ON public.calendar_jobs
  FOR SELECT TO authenticated
  USING (public.is_owner() OR (public.is_salesman() AND user_id = auth.uid()));

-- import_batches & data_issues (owner only)
CREATE POLICY import_batches_owner_all ON public.import_batches
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY data_issues_owner_all ON public.data_issues
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
