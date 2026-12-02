import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { getIstToday } from '@/lib/dates';

export async function POST(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active || actor.role !== 'owner') {
    return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
  }

  let body: {
    action?: string;
    site_ids?: string[];
    site_id?: string;
    assigned_to?: string | null;
    reason?: string;
    competitor_brand?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const today = getIstToday();

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();

    if (body.action === 'bulk_assign' && Array.isArray(body.site_ids)) {
      for (const sid of body.site_ids) {
        const site = store.sites.find((s) => s.id === sid);
        if (!site) continue;
        const old = site.assigned_to;
        site.assigned_to = body.assigned_to ?? null;
        if (body.assigned_to) {
          for (const fu of store.follow_ups) {
            if (fu.site_id === sid && fu.kind === 'site_visit' && fu.status === 'open') {
              fu.assigned_to = body.assigned_to;
            }
          }
        }
        store.activity_log.unshift({
          id: crypto.randomUUID(),
          server_time: new Date().toISOString(),
          event_date: today,
          actor_id: actor.id,
          actor_role: actor.role,
          entity_type: 'site',
          entity_id: sid,
          salesman_id: body.assigned_to ?? null,
          action: 'assign_site',
          remarks: `${site.site_code} reassigned (${old ?? 'unassigned'} -> ${body.assigned_to ?? 'unassigned'})`,
          source: 'app',
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'remove' && body.site_id) {
      const site = store.sites.find((s) => s.id === body.site_id);
      if (!site) return NextResponse.json({ error: 'Site not found' }, { status: 404 });
      site.status = 'removed';
      site.remove_reason = body.reason ?? 'Removed by owner';
      site.lost_competitor_brand = body.competitor_brand ?? null;
      for (const fu of store.follow_ups) {
        if (fu.site_id === site.id && fu.status === 'open') {
          fu.status = 'cancelled';
        }
      }
      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'site',
        entity_id: site.id,
        salesman_id: site.assigned_to,
        action: 'remove_site',
        remarks: `${site.site_code}: ${site.remove_reason}`,
        source: 'app',
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'restore' && body.site_id) {
      const site = store.sites.find((s) => s.id === body.site_id);
      if (!site) return NextResponse.json({ error: 'Site not found' }, { status: 404 });
      site.status = 'active';
      site.remove_reason = null;
      site.removal_requested_by = null;
      site.removal_request_reason = null;
      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'site',
        entity_id: site.id,
        salesman_id: site.assigned_to,
        action: 'restore_site',
        remarks: `${site.site_code} restored`,
        source: 'app',
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }

  const supabase = await createClient();
  if (body.action === 'bulk_assign' && Array.isArray(body.site_ids)) {
    for (const sid of body.site_ids) {
      const { error } = await supabase.rpc('rpc_assign_site', {
        p_site_id: sid,
        p_assigned_to: body.assigned_to ?? null,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'remove' && body.site_id) {
    const { error } = await supabase.rpc('rpc_remove_site', {
      p_site_id: body.site_id,
      p_reason: body.reason ?? 'Removed by owner',
      p_competitor_brand: body.competitor_brand ?? null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'restore' && body.site_id) {
    const { error } = await supabase.rpc('rpc_restore_site', {
      p_site_id: body.site_id,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
