import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { createSiteSchema } from '@/lib/validation/crm';
import { computeLeadStage, computePlanningStatus } from '@/lib/domain/rules';
import { getIstToday } from '@/lib/dates';

export async function GET() {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const today = getIstToday();
    const rows = store.sites
      .filter((s) => (actor.role === 'owner' ? true : s.assigned_to === actor.id))
      .map((s) => {
        const openFu = store.follow_ups.find(
          (f) => f.site_id === s.id && f.kind === 'site_visit' && f.status === 'open'
        );
        const planning = computePlanningStatus(openFu?.due_date ?? null, today);
        const lead = computeLeadStage({
          m1: s.milestone_1_contact,
          m2: s.milestone_2_visit,
          m3: s.milestone_3_needs,
          m4: s.milestone_4_quote,
          m5: s.milestone_5_order,
        });
        const contacts = store.site_contacts.filter((c) => c.site_id === s.id);
        return {
          ...s,
          open_follow_up_id: openFu?.id ?? null,
          next_follow_up_date: openFu?.due_date ?? null,
          next_follow_up_time: openFu?.due_time ?? null,
          next_follow_up_certainty: openFu?.certainty ?? null,
          next_action: openFu?.title ?? null,
          planning_status: planning.status,
          days_late: planning.daysLate,
          lead_stage: lead.stage,
          progress_pct: lead.progressPct,
          check_steps: lead.checkSteps,
          contacts,
        };
      });

    return NextResponse.json({ sites: rows, stages: store.stages });
  }

  const supabase = await createClient();
  const [{ data: sites, error }, { data: stages }] = await Promise.all([
    supabase.from('v_sites_summary').select('*').order('created_at', { ascending: false }),
    supabase.from('construction_stages').select('id, name, sort_order').order('sort_order'),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ sites: sites ?? [], stages: stages ?? [] });
}

export async function POST(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = createSiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const d = parsed.data;

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const today = getIstToday();
    const siteId = crypto.randomUUID();
    const siteCode = `SITE-${String(store.siteSeq).padStart(4, '0')}`;
    store.siteSeq += 1;

    const assignedTo = actor.role === 'salesman' ? actor.id : d.assigned_to || null;

    store.sites.unshift({
      id: siteId,
      site_code: siteCode,
      name: d.name,
      name_source: d.name_source,
      is_name_temporary: d.is_name_temporary,
      location: d.location,
      landmark: d.landmark ?? null,
      construction_stage_id: d.construction_stage_id || null,
      assigned_to: assignedTo,
      status: 'active',
      remove_reason: null,
      lost_competitor_brand: null,
      removal_requested_by: null,
      removal_request_reason: null,
      follow_up_interval_days: store.settings.default_site_interval_days,
      last_completed_visit_date: null,
      milestone_1_contact: Boolean(d.client_phone || d.architect_phone || d.carpenter_phone),
      milestone_2_visit: false,
      milestone_3_needs: false,
      milestone_4_quote: false,
      milestone_5_order: false,
      remarks: d.remarks ?? null,
      photo_url: null,
      date_located: today,
    });

    const contactsToAdd: Array<{ role: 'architect' | 'client' | 'carpenter'; name: string; phone: string | null }> = [];
    if (d.architect_name || d.architect_phone) {
      contactsToAdd.push({ role: 'architect', name: d.architect_name || 'Architect', phone: d.architect_phone });
    }
    if (d.client_name || d.client_phone) {
      contactsToAdd.push({ role: 'client', name: d.client_name || 'Client', phone: d.client_phone });
    }
    if (d.carpenter_name || d.carpenter_phone) {
      contactsToAdd.push({ role: 'carpenter', name: d.carpenter_name || 'Carpenter', phone: d.carpenter_phone });
    }
    for (const c of contactsToAdd) {
      store.site_contacts.push({ id: crypto.randomUUID(), site_id: siteId, ...c });
    }

    if (d.first_follow_up_date && assignedTo) {
      store.follow_ups.push({
        id: crypto.randomUUID(),
        kind: 'site_visit',
        site_id: siteId,
        architect_id: null,
        assigned_to: assignedTo,
        title: 'First site visit',
        due_date: d.first_follow_up_date,
        due_time: null,
        certainty: 'confirmed',
        source: 'manual',
        status: 'open',
        previous_id: null,
        reason: null,
        completed_at: null,
      });
    }

    store.activity_log.unshift({
      id: crypto.randomUUID(),
      server_time: new Date().toISOString(),
      event_date: today,
      actor_id: actor.id,
      actor_role: actor.role,
      entity_type: 'site',
      entity_id: siteId,
      salesman_id: assignedTo,
      action: 'create_site',
      next_follow_up_date: d.first_follow_up_date ?? null,
      remarks: `${siteCode}: ${d.name} (${d.location})`,
      source: 'app',
    });

    return NextResponse.json({ id: siteId, site_code: siteCode }, { status: 201 });
  }

  const supabase = await createClient();
  const { data: siteId, error } = await supabase.rpc('rpc_create_site', {
    p_name: d.name,
    p_name_source: d.name_source,
    p_location: d.location,
    p_is_name_temporary: d.is_name_temporary,
    p_landmark: d.landmark ?? null,
    p_construction_stage_id: d.construction_stage_id || null,
    p_assigned_to: actor.role === 'owner' ? d.assigned_to || null : null,
    p_remarks: d.remarks ?? null,
    p_first_follow_up_date: d.first_follow_up_date || null,
  });

  if (error || !siteId) {
    return NextResponse.json({ error: error?.message ?? 'Failed to create site' }, { status: 400 });
  }

  const contacts = [
    d.architect_name || d.architect_phone
      ? { site_id: siteId, role: 'architect', name: d.architect_name || 'Architect', phone: d.architect_phone }
      : null,
    d.client_name || d.client_phone
      ? { site_id: siteId, role: 'client', name: d.client_name || 'Client', phone: d.client_phone }
      : null,
    d.carpenter_name || d.carpenter_phone
      ? { site_id: siteId, role: 'carpenter', name: d.carpenter_name || 'Carpenter', phone: d.carpenter_phone }
      : null,
  ].filter((c): c is { site_id: string; role: string; name: string; phone: string | null } => c !== null);

  if (contacts.length > 0) {
    await supabase.from('site_contacts').insert(contacts);
  }

  return NextResponse.json({ id: siteId }, { status: 201 });
}
