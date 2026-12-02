-- 0004_rpcs_and_rules.sql
-- SECURITY DEFINER RPCs with auth.uid(), role, is_active, ownership checks, and fixed search_path

-- Helper: assert active caller and return profile
CREATE OR REPLACE FUNCTION public.require_active_profile()
RETURNS public.profiles
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no authenticated user';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Forbidden: user is inactive or profile missing';
  END IF;

  RETURN v_profile;
END;
$$;

-- Helper: next working day in IST (skips Sunday & holidays/leaves)
CREATE OR REPLACE FUNCTION public.next_working_day(p_date date, p_user_id uuid DEFAULT NULL)
RETURNS date
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_d date := p_date;
  v_guard int := 0;
BEGIN
  WHILE v_guard < 30 LOOP
    -- Sunday = 0 in PostgreSQL EXTRACT(DOW FROM date)
    IF EXTRACT(DOW FROM v_d) <> 0
       AND NOT EXISTS (
         SELECT 1 FROM public.holidays h
         WHERE h.holiday_date = v_d AND h.is_working_override = false
       )
       AND (
         p_user_id IS NULL OR NOT EXISTS (
           SELECT 1 FROM public.user_leaves l
           WHERE l.user_id = p_user_id AND l.leave_date = v_d
         )
       )
    THEN
      RETURN v_d;
    END IF;
    v_d := v_d + 1;
    v_guard := v_guard + 1;
  END LOOP;
  RETURN p_date;
END;
$$;

-- 1. Create Site (Salesman auto-assigned to self; Owner can assign)
CREATE OR REPLACE FUNCTION public.rpc_create_site(
  p_name text,
  p_name_source text,
  p_location text,
  p_is_name_temporary boolean DEFAULT false,
  p_landmark text DEFAULT NULL,
  p_construction_stage_id uuid DEFAULT NULL,
  p_assigned_to uuid DEFAULT NULL,
  p_remarks text DEFAULT NULL,
  p_first_follow_up_date date DEFAULT NULL,
  p_follow_up_interval_days int DEFAULT 7
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_assigned uuid;
  v_site_id uuid;
  v_site_code text;
BEGIN
  v_actor := public.require_active_profile();

  IF v_actor.role = 'salesman' THEN
    v_assigned := v_actor.id;
  ELSIF v_actor.role = 'owner' THEN
    v_assigned := p_assigned_to;
  ELSE
    RAISE EXCEPTION 'Forbidden role';
  END IF;

  INSERT INTO public.sites (
    name, name_source, is_name_temporary, location, landmark,
    construction_stage_id, assigned_to, follow_up_interval_days,
    remarks, date_located, created_by
  )
  VALUES (
    trim(p_name), p_name_source, COALESCE(p_is_name_temporary, false), trim(p_location), p_landmark,
    p_construction_stage_id, v_assigned, COALESCE(p_follow_up_interval_days, 7),
    p_remarks, public.ist_today(), v_actor.id
  )
  RETURNING id, site_code INTO v_site_id, v_site_code;

  IF p_first_follow_up_date IS NOT NULL AND v_assigned IS NOT NULL THEN
    INSERT INTO public.follow_ups (
      kind, site_id, assigned_to, due_date, certainty, source, status, created_by
    )
    VALUES (
      'site_visit', v_site_id, v_assigned, p_first_follow_up_date, 'confirmed', 'manual', 'open', v_actor.id
    );
  END IF;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'site', v_site_id, v_assigned,
    'create_site', public.ist_today(), NULL, p_first_follow_up_date,
    p_remarks, jsonb_build_object('site_code', v_site_code, 'name', trim(p_name))
  );

  RETURN v_site_id;
END;
$$;

-- 2. Owner: Assign / Reassign Site
CREATE OR REPLACE FUNCTION public.rpc_assign_site(
  p_site_id uuid,
  p_assigned_to uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_old_assigned uuid;
BEGIN
  v_actor := public.require_active_profile();
  IF v_actor.role <> 'owner' THEN
    RAISE EXCEPTION 'Forbidden: owner only';
  END IF;

  SELECT assigned_to INTO v_old_assigned FROM public.sites WHERE id = p_site_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Site not found';
  END IF;

  UPDATE public.sites SET assigned_to = p_assigned_to WHERE id = p_site_id;

  IF p_assigned_to IS NOT NULL THEN
    UPDATE public.follow_ups
    SET assigned_to = p_assigned_to
    WHERE site_id = p_site_id AND kind = 'site_visit' AND status = 'open';
  END IF;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'site', p_site_id, p_assigned_to,
    'assign_site', public.ist_today(), NULL, NULL, NULL,
    jsonb_build_object('assigned_to', jsonb_build_object('old', v_old_assigned, 'new', p_assigned_to))
  );
END;
$$;

-- 3. Salesman: Request Site Removal (cannot remove directly)
CREATE OR REPLACE FUNCTION public.rpc_request_site_removal(
  p_site_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_site public.sites;
BEGIN
  v_actor := public.require_active_profile();
  IF length(trim(coalesce(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'Reason is required';
  END IF;

  SELECT * INTO v_site FROM public.sites WHERE id = p_site_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Site not found';
  END IF;

  IF v_actor.role = 'salesman' AND v_site.assigned_to <> v_actor.id THEN
    RAISE EXCEPTION 'Forbidden: site not assigned to you';
  END IF;

  UPDATE public.sites
  SET removal_requested_by = v_actor.id,
      removal_request_reason = trim(p_reason)
  WHERE id = p_site_id;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'site', p_site_id, v_site.assigned_to,
    'request_site_removal', public.ist_today(), NULL, NULL, trim(p_reason), NULL
  );
END;
$$;

-- 4. Owner: Remove or Restore Site
CREATE OR REPLACE FUNCTION public.rpc_remove_site(
  p_site_id uuid,
  p_reason text,
  p_competitor_brand text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_site public.sites;
BEGIN
  v_actor := public.require_active_profile();
  IF v_actor.role <> 'owner' THEN
    RAISE EXCEPTION 'Forbidden: owner only';
  END IF;

  SELECT * INTO v_site FROM public.sites WHERE id = p_site_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site not found'; END IF;

  UPDATE public.sites
  SET status = 'removed',
      remove_reason = trim(p_reason),
      lost_competitor_brand = p_competitor_brand
  WHERE id = p_site_id;

  UPDATE public.follow_ups
  SET status = 'cancelled', reason = 'Site removed: ' || trim(p_reason)
  WHERE site_id = p_site_id AND status = 'open';

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'site', p_site_id, v_site.assigned_to,
    'remove_site', public.ist_today(), NULL, NULL, trim(p_reason),
    jsonb_build_object('status', jsonb_build_object('old', v_site.status, 'new', 'removed'))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_restore_site(p_site_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_site public.sites;
BEGIN
  v_actor := public.require_active_profile();
  IF v_actor.role <> 'owner' THEN
    RAISE EXCEPTION 'Forbidden: owner only';
  END IF;

  SELECT * INTO v_site FROM public.sites WHERE id = p_site_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site not found'; END IF;

  UPDATE public.sites
  SET status = 'active',
      remove_reason = NULL,
      removal_requested_by = NULL,
      removal_request_reason = NULL
  WHERE id = p_site_id;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'site', p_site_id, v_site.assigned_to,
    'restore_site', public.ist_today(), NULL, NULL, NULL,
    jsonb_build_object('status', jsonb_build_object('old', v_site.status, 'new', 'active'))
  );
END;
$$;

-- 5. Log Completed Site Visit (RPC-only; updates last_completed_visit_date, milestones, follow-ups)
CREATE OR REPLACE FUNCTION public.rpc_log_site_visit(
  p_site_id uuid,
  p_visit_date date,
  p_result text,
  p_discussion text DEFAULT NULL,
  p_product_req text DEFAULT NULL,
  p_thickness_spec text DEFAULT NULL,
  p_approx_qty text DEFAULT NULL,
  p_rate_discussed text DEFAULT NULL,
  p_construction_stage_id uuid DEFAULT NULL,
  p_milestone_1 boolean DEFAULT NULL,
  p_milestone_2 boolean DEFAULT true,
  p_milestone_3 boolean DEFAULT NULL,
  p_milestone_4 boolean DEFAULT NULL,
  p_next_action text DEFAULT NULL,
  p_next_date date DEFAULT NULL,
  p_next_source text DEFAULT 'auto',
  p_remarks text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_site public.sites;
  v_visit_id uuid;
  v_computed_next date;
BEGIN
  v_actor := public.require_active_profile();
  IF p_visit_date > public.ist_today() THEN
    RAISE EXCEPTION 'Completed visit date cannot be in the future';
  END IF;

  SELECT * INTO v_site FROM public.sites WHERE id = p_site_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site not found'; END IF;
  IF v_actor.role = 'salesman' AND v_site.assigned_to <> v_actor.id THEN
    RAISE EXCEPTION 'Forbidden: site not assigned to you';
  END IF;

  INSERT INTO public.visits (
    site_id, salesman_id, visit_date, result, discussion,
    product_req, thickness_spec, approx_qty, rate_discussed,
    construction_stage_id, next_action, remarks, created_by
  )
  VALUES (
    p_site_id, COALESCE(v_site.assigned_to, v_actor.id), p_visit_date, p_result, p_discussion,
    p_product_req, p_thickness_spec, p_approx_qty, p_rate_discussed,
    COALESCE(p_construction_stage_id, v_site.construction_stage_id), p_next_action, p_remarks, v_actor.id
  )
  RETURNING id INTO v_visit_id;

  -- Update site last_completed_visit_date (only advance, never regress) and milestones
  UPDATE public.sites
  SET last_completed_visit_date = GREATEST(COALESCE(last_completed_visit_date, p_visit_date), p_visit_date),
      construction_stage_id = COALESCE(p_construction_stage_id, construction_stage_id),
      milestone_1_contact = COALESCE(p_milestone_1, milestone_1_contact),
      milestone_2_visit = COALESCE(p_milestone_2, true),
      milestone_3_needs = COALESCE(p_milestone_3, milestone_3_needs),
      milestone_4_quote = COALESCE(p_milestone_4, milestone_4_quote)
  WHERE id = p_site_id;

  -- Close existing open visit follow-up
  UPDATE public.follow_ups
  SET status = 'done', completed_at = now(), completed_by = v_actor.id
  WHERE site_id = p_site_id AND kind = 'site_visit' AND status = 'open';

  -- Create next open follow-up
  v_computed_next := COALESCE(
    p_next_date,
    public.next_working_day(p_visit_date + v_site.follow_up_interval_days, v_site.assigned_to)
  );

  IF v_site.assigned_to IS NOT NULL THEN
    INSERT INTO public.follow_ups (
      kind, site_id, assigned_to, title, due_date, certainty, source, status, created_by
    )
    VALUES (
      'site_visit', p_site_id, v_site.assigned_to, p_next_action, v_computed_next,
      'confirmed', COALESCE(p_next_source, 'auto'), 'open', v_actor.id
    );
  END IF;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'site', p_site_id, v_site.assigned_to,
    'log_visit', p_visit_date, NULL, v_computed_next, p_remarks,
    jsonb_build_object('visit_id', v_visit_id, 'result', p_result)
  );

  RETURN v_visit_id;
END;
$$;

-- 6. Log Phone Call (NEVER updates last_completed_visit_date)
CREATE OR REPLACE FUNCTION public.rpc_log_site_call(
  p_site_id uuid,
  p_call_date date,
  p_call_result text,
  p_remarks text DEFAULT NULL,
  p_next_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_site public.sites;
  v_call_id uuid;
  v_open_id uuid;
BEGIN
  v_actor := public.require_active_profile();
  SELECT * INTO v_site FROM public.sites WHERE id = p_site_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site not found'; END IF;
  IF v_actor.role = 'salesman' AND v_site.assigned_to <> v_actor.id THEN
    RAISE EXCEPTION 'Forbidden: site not assigned to you';
  END IF;

  INSERT INTO public.calls (
    site_id, salesman_id, call_date, call_result, remarks, created_by
  )
  VALUES (
    p_site_id, COALESCE(v_site.assigned_to, v_actor.id), p_call_date, p_call_result, p_remarks, v_actor.id
  )
  RETURNING id INTO v_call_id;

  IF p_next_date IS NOT NULL AND v_site.assigned_to IS NOT NULL THEN
    SELECT id INTO v_open_id FROM public.follow_ups
    WHERE site_id = p_site_id AND kind = 'site_visit' AND status = 'open';

    IF v_open_id IS NOT NULL THEN
      UPDATE public.follow_ups SET status = 'rescheduled', reason = 'Updated from call' WHERE id = v_open_id;
    END IF;

    INSERT INTO public.follow_ups (
      kind, site_id, assigned_to, due_date, certainty, source, status, previous_id, created_by
    )
    VALUES (
      'site_visit', p_site_id, v_site.assigned_to, p_next_date, 'confirmed', 'manual', 'open', v_open_id, v_actor.id
    );
  END IF;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'site', p_site_id, v_site.assigned_to,
    'log_call', p_call_date, p_call_result, p_next_date, p_remarks,
    jsonb_build_object('call_id', v_call_id)
  );

  RETURN v_call_id;
END;
$$;

-- 7. Reschedule Follow-up (never counts as a visit)
CREATE OR REPLACE FUNCTION public.rpc_reschedule_follow_up(
  p_follow_up_id uuid,
  p_new_date date,
  p_certainty text,
  p_reason text,
  p_new_time time DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_old public.follow_ups;
  v_new_id uuid;
BEGIN
  v_actor := public.require_active_profile();
  SELECT * INTO v_old FROM public.follow_ups WHERE id = p_follow_up_id FOR UPDATE;
  IF NOT FOUND OR v_old.status <> 'open' THEN
    RAISE EXCEPTION 'Open follow-up not found';
  END IF;
  IF v_actor.role = 'salesman' AND v_old.assigned_to <> v_actor.id THEN
    RAISE EXCEPTION 'Forbidden: follow-up not assigned to you';
  END IF;

  UPDATE public.follow_ups
  SET status = 'rescheduled', reason = trim(p_reason)
  WHERE id = v_old.id;

  INSERT INTO public.follow_ups (
    kind, site_id, architect_id, assigned_to, title,
    due_date, due_time, certainty, source, status, previous_id, reason, created_by
  )
  VALUES (
    v_old.kind, v_old.site_id, v_old.architect_id, v_old.assigned_to, v_old.title,
    p_new_date, p_new_time, p_certainty, 'manual', 'open', v_old.id, trim(p_reason), v_actor.id
  )
  RETURNING id INTO v_new_id;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, COALESCE(CASE WHEN v_old.site_id IS NOT NULL THEN 'site' ELSE 'architect' END, 'follow_up'),
    COALESCE(v_old.site_id, v_old.architect_id), v_old.assigned_to,
    'reschedule_follow_up', public.ist_today(), NULL, p_new_date, trim(p_reason),
    jsonb_build_object('old_date', v_old.due_date, 'new_date', p_new_date, 'certainty', p_certainty)
  );

  RETURN v_new_id;
END;
$$;

-- 8. Report Order (Salesman: order_number, order_date, value_inr stay NULL)
CREATE OR REPLACE FUNCTION public.rpc_report_order(p_site_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_site public.sites;
  v_order_id uuid;
BEGIN
  v_actor := public.require_active_profile();
  SELECT * INTO v_site FROM public.sites WHERE id = p_site_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site not found'; END IF;
  IF v_actor.role = 'salesman' AND v_site.assigned_to <> v_actor.id THEN
    RAISE EXCEPTION 'Forbidden: site not assigned to you';
  END IF;

  INSERT INTO public.orders (site_id, salesman_id, status, reported_by)
  VALUES (p_site_id, COALESCE(v_site.assigned_to, v_actor.id), 'reported', v_actor.id)
  RETURNING id INTO v_order_id;

  UPDATE public.sites SET milestone_5_order = true WHERE id = p_site_id;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'order', v_order_id, v_site.assigned_to,
    'report_order', public.ist_today(), NULL, NULL, NULL,
    jsonb_build_object('site_id', p_site_id)
  );

  RETURN v_order_id;
END;
$$;

-- 9. Verify / Reject Order (Owner only)
CREATE OR REPLACE FUNCTION public.rpc_verify_order(
  p_order_id uuid,
  p_order_number text,
  p_order_date date,
  p_value_inr numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_order public.orders;
BEGIN
  v_actor := public.require_active_profile();
  IF v_actor.role <> 'owner' THEN
    RAISE EXCEPTION 'Forbidden: owner only';
  END IF;
  IF p_order_date > public.ist_today() THEN
    RAISE EXCEPTION 'Order date cannot be in the future';
  END IF;
  IF p_value_inr IS NULL OR p_value_inr <= 0 THEN
    RAISE EXCEPTION 'Order value must be > 0';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  UPDATE public.orders
  SET order_number = trim(p_order_number),
      order_date = p_order_date,
      value_inr = p_value_inr,
      status = 'verified',
      verified_by = v_actor.id,
      verified_at = now()
  WHERE id = p_order_id;

  UPDATE public.sites SET status = 'won', milestone_5_order = true WHERE id = v_order.site_id;

  UPDATE public.follow_ups
  SET status = 'cancelled', reason = 'Site converted (order verified)'
  WHERE site_id = v_order.site_id AND status = 'open';

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'order', p_order_id, v_order.salesman_id,
    'verify_order', p_order_date, NULL, NULL, NULL,
    jsonb_build_object('order_number', trim(p_order_number), 'value_inr', p_value_inr)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_reject_order(
  p_order_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_order public.orders;
BEGIN
  v_actor := public.require_active_profile();
  IF v_actor.role <> 'owner' THEN
    RAISE EXCEPTION 'Forbidden: owner only';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  UPDATE public.orders
  SET status = 'rejected', rejection_reason = trim(p_reason)
  WHERE id = p_order_id;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'order', p_order_id, v_order.salesman_id,
    'reject_order', public.ist_today(), NULL, NULL, trim(p_reason), NULL
  );
END;
$$;

-- 10. Fuel Entry & End-KM Completion (server-computed rate & amount)
CREATE OR REPLACE FUNCTION public.rpc_submit_fuel_entry(
  p_salesman_id uuid,
  p_entry_date date,
  p_day_type text,
  p_start_km int DEFAULT NULL,
  p_end_km int DEFAULT NULL,
  p_remarks text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_target public.profiles;
  v_rate numeric(6,2);
  v_prev_end int;
  v_issues text[] := '{}'::text[];
  v_has_issue boolean := false;
  v_km int := NULL;
  v_amount numeric(10,2) := NULL;
  v_entry_id uuid;
BEGIN
  v_actor := public.require_active_profile();
  IF v_actor.role = 'salesman' THEN
    IF p_salesman_id <> v_actor.id OR v_actor.fuel_enabled IS NOT TRUE THEN
      RAISE EXCEPTION 'Forbidden: fuel entry not enabled for this user';
    END IF;
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_salesman_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Salesman not found'; END IF;

  SELECT rate_per_km INTO v_rate
  FROM public.fuel_rates
  WHERE effective_from <= p_entry_date
  ORDER BY effective_from DESC
  LIMIT 1;
  v_rate := COALESCE(v_rate, 4.00);

  IF p_day_type = 'working' THEN
    IF p_start_km IS NULL THEN v_issues := array_append(v_issues, 'missing_start'); END IF;
    IF p_end_km IS NULL THEN v_issues := array_append(v_issues, 'missing_end'); END IF;
    IF p_start_km IS NOT NULL AND p_end_km IS NOT NULL AND p_end_km < p_start_km THEN
      v_issues := array_append(v_issues, 'end_less_than_start');
    END IF;

    SELECT end_km INTO v_prev_end
    FROM public.fuel_entries
    WHERE salesman_id = p_salesman_id AND entry_date < p_entry_date AND end_km IS NOT NULL
    ORDER BY entry_date DESC
    LIMIT 1;

    IF v_prev_end IS NOT NULL AND p_start_km IS NOT NULL AND p_start_km < v_prev_end THEN
      v_issues := array_append(v_issues, 'overlap_below_previous_end');
    END IF;

    v_has_issue := cardinality(v_issues) > 0;
    IF NOT v_has_issue THEN
      v_km := p_end_km - p_start_km;
      v_amount := v_km * v_rate;
    END IF;
  ELSE
    v_km := 0;
    v_amount := 0;
  END IF;

  INSERT INTO public.fuel_entries (
    salesman_id, entry_date, day_type, start_km, end_km,
    km_total, rate_per_km, amount_inr, has_issue, issue_reasons, remarks, created_by
  )
  VALUES (
    p_salesman_id, p_entry_date, p_day_type, p_start_km, p_end_km,
    v_km, v_rate, v_amount, v_has_issue, v_issues, p_remarks, v_actor.id
  )
  RETURNING id INTO v_entry_id;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'fuel_entry', v_entry_id, p_salesman_id,
    'submit_fuel_entry', p_entry_date, NULL, NULL, p_remarks,
    jsonb_build_object('day_type', p_day_type, 'has_issue', v_has_issue, 'amount_inr', v_amount)
  );

  RETURN v_entry_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_complete_fuel_end_km(
  p_entry_id uuid,
  p_end_km int,
  p_reason text DEFAULT 'End KM added'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
  v_entry public.fuel_entries;
  v_issues text[] := '{}'::text[];
  v_has_issue boolean := false;
  v_km int := NULL;
  v_amount numeric(10,2) := NULL;
BEGIN
  v_actor := public.require_active_profile();
  SELECT * INTO v_entry FROM public.fuel_entries WHERE id = p_entry_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Fuel entry not found'; END IF;

  IF v_actor.role = 'salesman' AND (v_entry.salesman_id <> v_actor.id OR v_actor.fuel_enabled IS NOT TRUE) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF v_entry.start_km IS NULL THEN v_issues := array_append(v_issues, 'missing_start'); END IF;
  IF p_end_km IS NULL THEN v_issues := array_append(v_issues, 'missing_end'); END IF;
  IF v_entry.start_km IS NOT NULL AND p_end_km IS NOT NULL AND p_end_km < v_entry.start_km THEN
    v_issues := array_append(v_issues, 'end_less_than_start');
  END IF;

  v_has_issue := cardinality(v_issues) > 0;
  IF NOT v_has_issue THEN
    v_km := p_end_km - v_entry.start_km;
    v_amount := v_km * COALESCE(v_entry.rate_per_km, 4.00);
  END IF;

  UPDATE public.fuel_entries
  SET end_km = p_end_km,
      km_total = v_km,
      amount_inr = v_amount,
      has_issue = v_has_issue,
      issue_reasons = v_issues,
      correction_reason = p_reason
  WHERE id = p_entry_id;

  PERFORM public.write_activity_log(
    v_actor.id, v_actor.role, 'fuel_entry', p_entry_id, v_entry.salesman_id,
    'complete_fuel_end_km', v_entry.entry_date, NULL, NULL, p_reason,
    jsonb_build_object('end_km', jsonb_build_object('old', v_entry.end_km, 'new', p_end_km), 'amount_inr', v_amount)
  );
END;
$$;

-- 11. Safe Calendar Status RPC (never returns tokens)
CREATE OR REPLACE FUNCTION public.rpc_get_my_calendar_status()
RETURNS TABLE (status text, google_email text, last_error text, updated_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.profiles;
BEGIN
  v_actor := public.require_active_profile();
  RETURN QUERY
  SELECT c.status, c.google_email, c.last_error, c.updated_at
  FROM public.calendar_connections c
  WHERE c.user_id = v_actor.id;
END;
$$;
