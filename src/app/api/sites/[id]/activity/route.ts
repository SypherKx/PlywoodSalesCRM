import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { addDays, format, parseISO } from 'date-fns';
import { getCurrentProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import {
  expectedOrderSchema,
  logCallSchema,
  logVisitSchema,
  rescheduleSchema,
} from '@/lib/validation/crm';
import { getIstToday, nextWorkingDayIso } from '@/lib/dates';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: siteId } = await context.params;
  let body: { type?: string; [key: string]: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const actionType = body.type;
  const today = getIstToday();

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const site = store.sites.find((s) => s.id === siteId);
    if (!site) return NextResponse.json({ error: 'Site not found' }, { status: 404 });
    if (actor.role === 'salesman' && site.assigned_to !== actor.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (actionType === 'visit') {
      const parsed = logVisitSchema.safeParse({ ...body, site_id: siteId });
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
      }
      const d = parsed.data;
      if (d.visit_date > today) {
        return NextResponse.json({ error: 'Future date completed visit ke liye allowed nahi hai' }, { status: 400 });
      }

      store.visits.unshift({
        id: crypto.randomUUID(),
        site_id: siteId,
        salesman_id: site.assigned_to ?? actor.id,
        visit_date: d.visit_date,
        result: d.result,
        discussion: d.discussion ?? null,
        product_req: d.product_req ?? null,
        thickness_spec: d.thickness_spec ?? null,
        approx_qty: d.approx_qty ?? null,
        rate_discussed: d.rate_discussed ?? null,
        next_action: d.next_action ?? null,
        remarks: d.remarks ?? null,
      });

      if (!site.last_completed_visit_date || d.visit_date > site.last_completed_visit_date) {
        site.last_completed_visit_date = d.visit_date;
      }
      if (d.construction_stage_id) site.construction_stage_id = d.construction_stage_id;
      if (typeof d.milestone_1_contact === 'boolean') site.milestone_1_contact = d.milestone_1_contact;
      site.milestone_2_visit = d.milestone_2_visit;
      if (typeof d.milestone_3_needs === 'boolean') site.milestone_3_needs = d.milestone_3_needs;
      if (typeof d.milestone_4_quote === 'boolean') site.milestone_4_quote = d.milestone_4_quote;

      const openFu = store.follow_ups.find(
        (f) => f.site_id === siteId && f.kind === 'site_visit' && f.status === 'open'
      );
      if (openFu) {
        openFu.status = 'done';
        openFu.completed_at = new Date().toISOString();
      }

      const rawAutoDate = format(
        addDays(parseISO(d.visit_date), site.follow_up_interval_days),
        'yyyy-MM-dd'
      );
      const nextDate = d.next_date || nextWorkingDayIso(rawAutoDate);

      if (site.assigned_to) {
        store.follow_ups.push({
          id: crypto.randomUUID(),
          kind: 'site_visit',
          site_id: siteId,
          architect_id: null,
          assigned_to: site.assigned_to,
          title: d.next_action ?? null,
          due_date: nextDate,
          due_time: null,
          certainty: 'confirmed',
          source: d.next_date ? 'manual' : 'auto',
          status: 'open',
          previous_id: null,
          reason: null,
          completed_at: null,
        });
      }

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: d.visit_date,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'site',
        entity_id: siteId,
        salesman_id: site.assigned_to,
        action: 'log_visit',
        next_follow_up_date: nextDate,
        remarks: `${site.site_code}: ${d.result}`,
        source: 'app',
      });

      return NextResponse.json({ ok: true, next_date: nextDate });
    }

    if (actionType === 'call') {
      const parsed = logCallSchema.safeParse({ ...body, site_id: siteId });
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
      }
      const d = parsed.data;
      store.calls.unshift({
        id: crypto.randomUUID(),
        site_id: siteId,
        salesman_id: site.assigned_to ?? actor.id,
        call_date: d.call_date,
        call_result: d.call_result,
        remarks: d.remarks ?? null,
      });

      if (d.next_date && site.assigned_to) {
        const openFu = store.follow_ups.find(
          (f) => f.site_id === siteId && f.kind === 'site_visit' && f.status === 'open'
        );
        if (openFu) openFu.status = 'rescheduled';
        store.follow_ups.push({
          id: crypto.randomUUID(),
          kind: 'site_visit',
          site_id: siteId,
          architect_id: null,
          assigned_to: site.assigned_to,
          title: openFu?.title ?? null,
          due_date: d.next_date,
          due_time: null,
          certainty: 'confirmed',
          source: 'manual',
          status: 'open',
          previous_id: openFu?.id ?? null,
          reason: 'Updated from call',
          completed_at: null,
        });
      }

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: d.call_date,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'site',
        entity_id: siteId,
        salesman_id: site.assigned_to,
        action: 'log_call',
        call_result: d.call_result,
        next_follow_up_date: d.next_date ?? null,
        remarks: `${site.site_code}: ${d.remarks ?? d.call_result}`,
        source: 'app',
      });

      return NextResponse.json({ ok: true });
    }

    if (actionType === 'reschedule') {
      const openFu = store.follow_ups.find(
        (f) => f.site_id === siteId && f.kind === 'site_visit' && f.status === 'open'
      );
      if (!openFu) {
        return NextResponse.json({ error: 'Koi open follow-up nahi hai' }, { status: 400 });
      }
      const parsed = rescheduleSchema.safeParse({ ...body, follow_up_id: openFu.id });
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
      }
      const d = parsed.data;
      openFu.status = 'rescheduled';
      openFu.reason = d.reason;

      store.follow_ups.push({
        id: crypto.randomUUID(),
        kind: 'site_visit',
        site_id: siteId,
        architect_id: null,
        assigned_to: openFu.assigned_to,
        title: openFu.title,
        due_date: d.new_date,
        due_time: d.new_time ?? null,
        certainty: d.certainty,
        source: 'manual',
        status: 'open',
        previous_id: openFu.id,
        reason: d.reason,
        completed_at: null,
      });

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'site',
        entity_id: siteId,
        salesman_id: site.assigned_to,
        action: 'reschedule_follow_up',
        next_follow_up_date: d.new_date,
        remarks: `${site.site_code}: ${d.reason} (${d.certainty})`,
        source: 'app',
      });

      return NextResponse.json({ ok: true });
    }

    if (actionType === 'expected_order') {
      const parsed = expectedOrderSchema.safeParse({ ...body, site_id: siteId });
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
      }
      const d = parsed.data;
      store.expected_orders.unshift({
        id: crypto.randomUUID(),
        site_id: siteId,
        salesman_id: site.assigned_to ?? actor.id,
        product: d.product,
        approx_qty: d.approx_qty ?? null,
        expected_date: d.expected_date,
        status: 'open',
        notes: d.notes ?? null,
      });

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'expected_order',
        entity_id: siteId,
        salesman_id: site.assigned_to,
        action: 'log_expected_order',
        remarks: `${site.site_code}: ${d.product} (${d.expected_date})`,
        source: 'app',
      });

      return NextResponse.json({ ok: true });
    }

    if (actionType === 'report_order') {
      store.orders.unshift({
        id: crypto.randomUUID(),
        site_id: siteId,
        salesman_id: site.assigned_to ?? actor.id,
        order_number: null,
        order_date: null,
        value_inr: null,
        status: 'reported',
        rejection_reason: null,
        reported_at: new Date().toISOString(),
        verified_at: null,
      });
      site.milestone_5_order = true;

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'order',
        entity_id: siteId,
        salesman_id: site.assigned_to,
        action: 'report_order',
        remarks: `${site.site_code}: Order reported for owner verification`,
        source: 'app',
      });

      return NextResponse.json({ ok: true });
    }

    if (actionType === 'request_removal') {
      const reason = String(body.reason ?? '').trim();
      if (!reason) return NextResponse.json({ error: 'Reason daalein' }, { status: 400 });
      site.removal_requested_by = actor.id;
      site.removal_request_reason = reason;
      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'site',
        entity_id: siteId,
        salesman_id: site.assigned_to,
        action: 'request_site_removal',
        remarks: `${site.site_code}: ${reason}`,
        source: 'app',
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown activity type' }, { status: 400 });
  }

  // Supabase mode
  const supabase = await createClient();

  if (actionType === 'visit') {
    const parsed = logVisitSchema.safeParse({ ...body, site_id: siteId });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
    }
    const d = parsed.data;
    const { data, error } = await supabase.rpc('rpc_log_site_visit', {
      p_site_id: siteId,
      p_visit_date: d.visit_date,
      p_result: d.result,
      p_discussion: d.discussion ?? null,
      p_product_req: d.product_req ?? null,
      p_thickness_spec: d.thickness_spec ?? null,
      p_approx_qty: d.approx_qty ?? null,
      p_rate_discussed: d.rate_discussed ?? null,
      p_construction_stage_id: d.construction_stage_id || null,
      p_milestone_1: d.milestone_1_contact ?? null,
      p_milestone_2: d.milestone_2_visit,
      p_milestone_3: d.milestone_3_needs ?? null,
      p_milestone_4: d.milestone_4_quote ?? null,
      p_next_action: d.next_action ?? null,
      p_next_date: d.next_date || null,
      p_next_source: d.next_date ? 'manual' : 'auto',
      p_remarks: d.remarks ?? null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, id: data });
  }

  if (actionType === 'call') {
    const parsed = logCallSchema.safeParse({ ...body, site_id: siteId });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
    }
    const d = parsed.data;
    const { data, error } = await supabase.rpc('rpc_log_site_call', {
      p_site_id: siteId,
      p_call_date: d.call_date,
      p_call_result: d.call_result,
      p_remarks: d.remarks ?? null,
      p_next_date: d.next_date || null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, id: data });
  }

  if (actionType === 'reschedule') {
    const { data: openFu } = await supabase
      .from('follow_ups')
      .select('id')
      .eq('site_id', siteId)
      .eq('kind', 'site_visit')
      .eq('status', 'open')
      .maybeSingle();
    if (!openFu) return NextResponse.json({ error: 'No open follow-up' }, { status: 400 });

    const parsed = rescheduleSchema.safeParse({ ...body, follow_up_id: openFu.id });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
    }
    const d = parsed.data;
    const { error } = await supabase.rpc('rpc_reschedule_follow_up', {
      p_follow_up_id: openFu.id,
      p_new_date: d.new_date,
      p_certainty: d.certainty,
      p_reason: d.reason,
      p_new_time: d.new_time || null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (actionType === 'expected_order') {
    const parsed = expectedOrderSchema.safeParse({ ...body, site_id: siteId });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
    }
    const d = parsed.data;
    const { error } = await supabase.from('expected_orders').insert({
      site_id: siteId,
      salesman_id: actor.id,
      product: d.product,
      approx_qty: d.approx_qty ?? null,
      expected_date: d.expected_date,
      notes: d.notes ?? null,
      created_by: actor.id,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (actionType === 'report_order') {
    const { error } = await supabase.rpc('rpc_report_order', { p_site_id: siteId });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (actionType === 'request_removal') {
    const { error } = await supabase.rpc('rpc_request_site_removal', {
      p_site_id: siteId,
      p_reason: String(body.reason ?? ''),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown activity type' }, { status: 400 });
}
