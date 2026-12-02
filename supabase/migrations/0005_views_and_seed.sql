-- 0005_views_and_seed.sql
-- Views with security_invoker = true + initial configuration seed

-- 1. Sites Summary View (derives agreed_next_date / next_follow_up_date from follow_ups)
CREATE OR REPLACE VIEW public.v_sites_summary
WITH (security_invoker = true) AS
SELECT
  s.*,
  CASE
    WHEN s.status = 'removed' THEN 'Removed'
    WHEN s.assigned_to IS NULL THEN 'To Assign'
    ELSE 'Assigned'
  END AS assignment_status,
  fu.id AS open_follow_up_id,
  fu.due_date AS next_follow_up_date,
  fu.due_time AS next_follow_up_time,
  fu.certainty AS next_follow_up_certainty,
  fu.source AS next_follow_up_source,
  CASE
    WHEN fu.due_date IS NULL THEN 'Needs Planning'
    WHEN fu.due_date < public.ist_today() THEN 'Overdue'
    WHEN fu.due_date = public.ist_today() THEN 'Due Today'
    ELSE 'Upcoming'
  END AS planning_status,
  CASE
    WHEN fu.due_date IS NOT NULL AND fu.due_date < public.ist_today()
    THEN (public.ist_today() - fu.due_date)
    ELSE 0
  END AS days_late,
  CASE
    WHEN s.milestone_5_order THEN 'Order Reported'
    WHEN s.milestone_4_quote THEN 'Quotation Shared'
    WHEN s.milestone_3_needs THEN 'Needs Collected'
    WHEN s.milestone_2_visit THEN 'Site Visited'
    WHEN s.milestone_1_contact THEN 'Contacted'
    ELSE 'New Lead'
  END AS lead_stage,
  (
    (CASE WHEN s.milestone_1_contact THEN 20 ELSE 0 END) +
    (CASE WHEN s.milestone_2_visit THEN 20 ELSE 0 END) +
    (CASE WHEN s.milestone_3_needs THEN 20 ELSE 0 END) +
    (CASE WHEN s.milestone_4_quote THEN 20 ELSE 0 END) +
    (CASE WHEN s.milestone_5_order THEN 20 ELSE 0 END)
  ) AS progress_pct
FROM public.sites s
LEFT JOIN public.follow_ups fu
  ON fu.site_id = s.id AND fu.kind = 'site_visit' AND fu.status = 'open';

-- 2. Architects Health View (derives next_visit_date from follow_ups)
CREATE OR REPLACE VIEW public.v_architects_health
WITH (security_invoker = true) AS
SELECT
  a.*,
  CASE a.priority
    WHEN 'A' THEN 15
    WHEN 'B' THEN 30
    WHEN 'C' THEN 60
    ELSE NULL
  END AS repeat_days,
  fu.id AS open_follow_up_id,
  fu.due_date AS next_visit_date,
  fu.certainty AS next_visit_certainty,
  fu.source AS next_visit_source,
  CASE
    WHEN a.relationship_status <> 'ACTIVE' THEN a.relationship_status
    WHEN a.priority IS NULL THEN 'Needs Setup'
    WHEN a.last_completed_visit_date IS NULL AND fu.due_date IS NULL THEN 'New'
    WHEN fu.due_date < public.ist_today() THEN 'At Risk'
    WHEN fu.due_date <= (public.ist_today() + COALESCE((SELECT (value)::int FROM public.app_settings WHERE key = 'architect_watch_days'), 3)) THEN 'Watch'
    ELSE 'On Track'
  END AS health_status
FROM public.architects a
LEFT JOIN public.follow_ups fu
  ON fu.architect_id = a.id AND fu.kind = 'architect_visit' AND fu.status = 'open';

-- Seed default settings & fuel rates (idempotent)
INSERT INTO public.app_settings (key, value)
VALUES
  ('default_site_interval_days', '7'::jsonb),
  ('architect_watch_days', '3'::jsonb),
  ('weekly_off_days', '["sunday"]'::jsonb),
  ('fuel_payable_start_date', '"2026-06-01"'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.fuel_rates (effective_from, rate_per_km)
VALUES
  ('2026-01-01', 4.00),
  ('2026-07-01', 5.00)
ON CONFLICT (effective_from) DO NOTHING;

INSERT INTO public.construction_stages (name, sort_order)
VALUES
  ('Excavation / Foundation', 1),
  ('RCC / Structure', 2),
  ('Brickwork / Plaster', 3),
  ('Woodwork / Carpentry Started', 4),
  ('Finishing / Polishing', 5)
ON CONFLICT (name) DO NOTHING;
