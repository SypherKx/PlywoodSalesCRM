-- 0001_core_schema.sql
-- Plywood Centre Field Sales CRM — Core Schema
-- Note: No now() inside CHECK constraints; future dates validated in triggers/RPCs.
-- gen_random_uuid() is built-in in PostgreSQL 13+.

-- Helper functions for IST (Asia/Kolkata) dates
CREATE OR REPLACE FUNCTION public.ist_now()
RETURNS timestamptz
LANGUAGE sql
STABLE
AS $$
  SELECT now();
$$;

CREATE OR REPLACE FUNCTION public.ist_today()
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date;
$$;

-- Sequence for human-readable site codes continuing after SITE-0017
CREATE SEQUENCE IF NOT EXISTS public.site_code_seq START WITH 18 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.next_site_code()
RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN 'SITE-' || lpad(nextval('public.site_code_seq')::text, 4, '0');
END;
$$;

-- 1. Profiles (linked to auth.users; no public signup)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(trim(full_name)) >= 2),
  phone text CHECK (phone IS NULL OR phone ~ '^[0-9]{10}$'),
  role text NOT NULL CHECK (role IN ('owner', 'salesman')),
  is_active boolean NOT NULL DEFAULT true,
  fuel_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Construction Stages
CREATE TABLE public.construction_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Import Batches (referenced by sites, architects, fuel)
CREATE TABLE public.import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filename text NOT NULL,
  tab_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('dry_run', 'approved', 'applied', 'failed')) DEFAULT 'dry_run',
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz
);

-- 4. Sites (agreed_next_date removed; derived from follow_ups)
CREATE TABLE public.sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_code text NOT NULL UNIQUE DEFAULT public.next_site_code(),
  name text NOT NULL CHECK (length(trim(name)) >= 1),
  name_source text NOT NULL CHECK (name_source IN ('architect', 'client')),
  is_name_temporary boolean NOT NULL DEFAULT false,
  location text NOT NULL CHECK (length(trim(location)) >= 1),
  landmark text,
  construction_stage_id uuid REFERENCES public.construction_stages(id),
  assigned_to uuid REFERENCES public.profiles(id),
  status text NOT NULL CHECK (status IN ('active', 'won', 'lost', 'removed')) DEFAULT 'active',
  remove_reason text,
  lost_competitor_brand text,
  removal_requested_by uuid REFERENCES public.profiles(id),
  removal_request_reason text,
  follow_up_interval_days int NOT NULL DEFAULT 7 CHECK (follow_up_interval_days BETWEEN 1 AND 365),
  last_completed_visit_date date,
  milestone_1_contact boolean NOT NULL DEFAULT false,
  milestone_2_visit boolean NOT NULL DEFAULT false,
  milestone_3_needs boolean NOT NULL DEFAULT false,
  milestone_4_quote boolean NOT NULL DEFAULT false,
  milestone_5_order boolean NOT NULL DEFAULT false,
  remarks text,
  photo_url text,
  date_located date,
  external_id text,
  import_batch_id uuid REFERENCES public.import_batches(id),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sites_assigned_status ON public.sites (assigned_to, status);
CREATE INDEX idx_sites_status ON public.sites (status);

-- 5. Site Contacts
CREATE TABLE public.site_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('architect', 'client', 'carpenter')),
  name text NOT NULL CHECK (length(trim(name)) >= 1),
  phone text CHECK (phone IS NULL OR phone ~ '^[0-9]{10}$'),
  is_primary boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_site_contacts_site_id ON public.site_contacts (site_id);

-- 6. Architects (agreed_next_date removed; derived from follow_ups)
CREATE TABLE public.architects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) >= 1),
  type text NOT NULL CHECK (type IN ('Architect', 'Interior Designer', 'Architect + Designer', 'Design Studio')),
  phone text CHECK (phone IS NULL OR phone ~ '^[0-9]{10}$'),
  area text,
  priority text CHECK (priority IS NULL OR priority IN ('A', 'B', 'C')),
  assigned_to uuid REFERENCES public.profiles(id),
  visit_with text,
  relationship_status text NOT NULL CHECK (relationship_status IN ('ACTIVE', 'PAUSED', 'ARCHIVED')) DEFAULT 'ACTIVE',
  initial_visit_date date,
  last_completed_visit_date date,
  remarks text,
  import_batch_id uuid REFERENCES public.import_batches(id),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_architects_assigned_status ON public.architects (assigned_to, relationship_status);

-- 7. Site-Architect link
CREATE TABLE public.site_architects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  architect_id uuid NOT NULL REFERENCES public.architects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (site_id, architect_id)
);

-- 8. Visits (RPC-written; future dates validated in trigger)
CREATE TABLE public.visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  salesman_id uuid NOT NULL REFERENCES public.profiles(id),
  visit_date date NOT NULL,
  result text NOT NULL,
  discussion text,
  product_req text,
  thickness_spec text,
  approx_qty text,
  rate_discussed text,
  construction_stage_id uuid REFERENCES public.construction_stages(id),
  milestones_snapshot jsonb,
  next_action text,
  remarks text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_visits_site_date ON public.visits (site_id, visit_date DESC);
CREATE INDEX idx_visits_salesman_date ON public.visits (salesman_id, visit_date DESC);

-- 9. Calls (RPC-written; never updates last_completed_visit_date)
CREATE TABLE public.calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  salesman_id uuid NOT NULL REFERENCES public.profiles(id),
  call_date date NOT NULL,
  call_result text NOT NULL CHECK (call_result IN ('baat_hui', 'nahi_uthaya', 'callback', 'not_interested')),
  remarks text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_calls_site_date ON public.calls (site_id, call_date DESC);

-- 10. Meetings (Architects; RPC-written)
CREATE TABLE public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  architect_id uuid NOT NULL REFERENCES public.architects(id) ON DELETE CASCADE,
  visited_by uuid NOT NULL REFERENCES public.profiles(id),
  accompanied_by text,
  meeting_date date NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('relationship_visit', 'new_site_referral', 'no_meeting')),
  discussion text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_meetings_arch_date ON public.meetings (architect_id, meeting_date DESC);

-- 11. Follow-ups (Single source of truth for next dates & promised actions; RPC-written)
CREATE TABLE public.follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('site_visit', 'architect_visit', 'promised_action')),
  site_id uuid REFERENCES public.sites(id) ON DELETE CASCADE,
  architect_id uuid REFERENCES public.architects(id) ON DELETE CASCADE,
  assigned_to uuid NOT NULL REFERENCES public.profiles(id),
  title text,
  due_date date NOT NULL,
  due_time time,
  certainty text NOT NULL CHECK (certainty IN ('tentative', 'confirmed')) DEFAULT 'confirmed',
  source text NOT NULL CHECK (source IN ('auto', 'client', 'owner', 'manual')) DEFAULT 'manual',
  status text NOT NULL CHECK (status IN ('open', 'done', 'rescheduled', 'cancelled')) DEFAULT 'open',
  previous_id uuid REFERENCES public.follow_ups(id),
  reason text,
  completed_at timestamptz,
  completed_by uuid REFERENCES public.profiles(id),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_follow_up_target CHECK (
    (kind = 'site_visit' AND site_id IS NOT NULL AND architect_id IS NULL) OR
    (kind IN ('architect_visit', 'promised_action') AND architect_id IS NOT NULL AND site_id IS NULL)
  )
);

CREATE UNIQUE INDEX uq_open_site_visit_follow_up
  ON public.follow_ups (site_id)
  WHERE kind = 'site_visit' AND status = 'open';

CREATE UNIQUE INDEX uq_open_architect_visit_follow_up
  ON public.follow_ups (architect_id)
  WHERE kind = 'architect_visit' AND status = 'open';

CREATE INDEX idx_follow_ups_assigned_open ON public.follow_ups (assigned_to, status, due_date);

-- 12. Expected Orders (separate from orders)
CREATE TABLE public.expected_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  salesman_id uuid NOT NULL REFERENCES public.profiles(id),
  product text NOT NULL,
  approx_qty text,
  expected_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'converted', 'cancelled')) DEFAULT 'open',
  notes text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Orders (salesman reports with NULL number/date/value; owner verifies with all 3)
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  salesman_id uuid NOT NULL REFERENCES public.profiles(id),
  order_number text UNIQUE,
  order_date date,
  value_inr numeric(12,2) CHECK (value_inr IS NULL OR value_inr > 0),
  status text NOT NULL CHECK (status IN ('reported', 'verified', 'rejected')) DEFAULT 'reported',
  rejection_reason text,
  reported_by uuid NOT NULL REFERENCES public.profiles(id),
  reported_at timestamptz NOT NULL DEFAULT now(),
  verified_by uuid REFERENCES public.profiles(id),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_verified_order_fields CHECK (
    status <> 'verified' OR (
      order_number IS NOT NULL AND
      order_date IS NOT NULL AND
      value_inr IS NOT NULL AND value_inr > 0 AND
      verified_by IS NOT NULL AND
      verified_at IS NOT NULL
    )
  )
);

-- Allow at most one verified first order per site
CREATE UNIQUE INDEX uq_orders_one_verified_per_site
  ON public.orders (site_id)
  WHERE status = 'verified';

-- 14. Activity Log (strictly append-only)
CREATE TABLE public.activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_time timestamptz NOT NULL DEFAULT now(),
  event_date date NOT NULL DEFAULT public.ist_today(),
  actor_id uuid REFERENCES public.profiles(id),
  actor_role text,
  entity_type text NOT NULL,
  entity_id uuid,
  salesman_id uuid REFERENCES public.profiles(id),
  action text NOT NULL,
  call_result text,
  next_follow_up_date date,
  remarks text,
  changed_fields jsonb,
  source text NOT NULL CHECK (source IN ('app', 'import', 'system')) DEFAULT 'app'
);

CREATE INDEX idx_activity_log_server_time ON public.activity_log (server_time DESC);
CREATE INDEX idx_activity_log_salesman ON public.activity_log (salesman_id, server_time DESC);
CREATE INDEX idx_activity_log_entity ON public.activity_log (entity_type, entity_id, server_time DESC);

-- 15. Fuel Rates, Entries, Opening Balance, Payments
CREATE TABLE public.fuel_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  effective_from date NOT NULL UNIQUE,
  rate_per_km numeric(6,2) NOT NULL CHECK (rate_per_km > 0),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.fuel_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salesman_id uuid NOT NULL REFERENCES public.profiles(id),
  entry_date date NOT NULL,
  day_type text NOT NULL CHECK (day_type IN ('working', 'holiday', 'leave', 'absent', 'no_travel')) DEFAULT 'working',
  start_km int,
  end_km int,
  km_total int,
  rate_per_km numeric(6,2),
  amount_inr numeric(10,2),
  has_issue boolean NOT NULL DEFAULT false,
  issue_reasons text[] NOT NULL DEFAULT '{}'::text[],
  correction_reason text,
  remarks text,
  import_batch_id uuid REFERENCES public.import_batches(id),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (salesman_id, entry_date)
);

CREATE TABLE public.fuel_opening_balance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salesman_id uuid NOT NULL REFERENCES public.profiles(id),
  effective_date date NOT NULL,
  amount_inr numeric(10,2) NOT NULL,
  notes text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (salesman_id, effective_date)
);

CREATE TABLE public.fuel_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salesman_id uuid NOT NULL REFERENCES public.profiles(id),
  payment_date date NOT NULL,
  amount_inr numeric(10,2) NOT NULL,
  entry_type text NOT NULL CHECK (entry_type IN ('payment', 'adjustment')) DEFAULT 'payment',
  mode text NOT NULL CHECK (mode IN ('cash', 'upi', 'other')) DEFAULT 'cash',
  reference text,
  adjustment_reason text,
  remarks text,
  import_batch_id uuid REFERENCES public.import_batches(id),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_adjustment_reason CHECK (
    entry_type <> 'adjustment' OR length(trim(coalesce(adjustment_reason, ''))) > 0
  )
);

-- 16. Holidays, Leaves, Settings
CREATE TABLE public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date date NOT NULL UNIQUE,
  name text NOT NULL,
  is_working_override boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_leaves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  leave_date date NOT NULL,
  reason text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, leave_date)
);

CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES public.profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 17. Google Calendar (Tokens never readable by clients)
CREATE TABLE public.calendar_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  google_email text,
  encrypted_refresh_token text NOT NULL,
  iv text NOT NULL,
  auth_tag text NOT NULL,
  status text NOT NULL CHECK (status IN ('connected', 'reconnect_required', 'disconnected')) DEFAULT 'connected',
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.calendar_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  follow_up_id uuid NOT NULL REFERENCES public.follow_ups(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('upsert', 'delete')),
  google_event_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'processing', 'done', 'failed')) DEFAULT 'pending',
  attempts int NOT NULL DEFAULT 0,
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 18. Data Issues (for import anomalies & invalid raw values)
CREATE TABLE public.data_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  import_batch_id uuid REFERENCES public.import_batches(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid,
  external_ref text,
  severity text NOT NULL CHECK (severity IN ('warning', 'error')) DEFAULT 'warning',
  code text NOT NULL,
  message text NOT NULL,
  raw_row jsonb,
  is_resolved boolean NOT NULL DEFAULT false,
  resolved_by uuid REFERENCES public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
