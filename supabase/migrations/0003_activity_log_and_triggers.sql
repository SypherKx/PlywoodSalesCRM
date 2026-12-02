-- 0003_activity_log_and_triggers.sql
-- Immutability guards, future-date validation triggers, updated_at triggers, and audit helper

-- 1. Activity Log Immutability (blocks UPDATE, DELETE, TRUNCATE even for superuser/service_role)
CREATE OR REPLACE FUNCTION public.prevent_activity_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'activity_log is append-only: % is not permitted', TG_OP;
END;
$$;

CREATE TRIGGER trg_activity_log_no_update_delete
  BEFORE UPDATE OR DELETE ON public.activity_log
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_activity_log_mutation();

CREATE TRIGGER trg_activity_log_no_truncate
  BEFORE TRUNCATE ON public.activity_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.prevent_activity_log_mutation();

-- 2. Future-date validation triggers (replaces now() in CHECK constraints)
CREATE OR REPLACE FUNCTION public.validate_visit_not_future()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.visit_date > public.ist_today() THEN
    RAISE EXCEPTION 'visit_date (%) cannot be in the future (IST today: %)', NEW.visit_date, public.ist_today();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_visits_not_future
  BEFORE INSERT OR UPDATE ON public.visits
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_visit_not_future();

CREATE OR REPLACE FUNCTION public.validate_order_not_future()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.order_date IS NOT NULL AND NEW.order_date > public.ist_today() THEN
    RAISE EXCEPTION 'order_date (%) cannot be in the future (IST today: %)', NEW.order_date, public.ist_today();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_orders_not_future
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_order_not_future();

-- 3. Generic updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_sites_updated_at BEFORE UPDATE ON public.sites FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_site_contacts_updated_at BEFORE UPDATE ON public.site_contacts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_architects_updated_at BEFORE UPDATE ON public.architects FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_visits_updated_at BEFORE UPDATE ON public.visits FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_calls_updated_at BEFORE UPDATE ON public.calls FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_meetings_updated_at BEFORE UPDATE ON public.meetings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_follow_ups_updated_at BEFORE UPDATE ON public.follow_ups FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_expected_orders_updated_at BEFORE UPDATE ON public.expected_orders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_fuel_entries_updated_at BEFORE UPDATE ON public.fuel_entries FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 4. Internal activity_log writer (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.write_activity_log(
  p_actor_id uuid,
  p_actor_role text,
  p_entity_type text,
  p_entity_id uuid,
  p_salesman_id uuid,
  p_action text,
  p_event_date date DEFAULT NULL,
  p_call_result text DEFAULT NULL,
  p_next_follow_up_date date DEFAULT NULL,
  p_remarks text DEFAULT NULL,
  p_changed_fields jsonb DEFAULT NULL,
  p_source text DEFAULT 'app'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_log_id uuid;
BEGIN
  INSERT INTO public.activity_log (
    event_date, actor_id, actor_role, entity_type, entity_id,
    salesman_id, action, call_result, next_follow_up_date,
    remarks, changed_fields, source
  )
  VALUES (
    COALESCE(p_event_date, public.ist_today()),
    p_actor_id,
    p_actor_role,
    p_entity_type,
    p_entity_id,
    p_salesman_id,
    p_action,
    p_call_result,
    p_next_follow_up_date,
    p_remarks,
    p_changed_fields,
    COALESCE(p_source, 'app')
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

REVOKE ALL ON FUNCTION public.write_activity_log(uuid, text, text, uuid, uuid, text, date, text, date, text, jsonb, text) FROM PUBLIC, anon, authenticated;
