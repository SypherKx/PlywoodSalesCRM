import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { verifyOrderSchema } from '@/lib/validation/crm';
import { getIstToday } from '@/lib/dates';

export async function GET() {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const orders = store.orders
      .filter((o) => (actor.role === 'owner' ? true : o.salesman_id === actor.id))
      .map((o) => {
        const site = store.sites.find((s) => s.id === o.site_id);
        const salesman = store.users.find((u) => u.id === o.salesman_id);
        return {
          ...o,
          site_code: site?.site_code ?? '—',
          site_name: site?.name ?? '—',
          salesman_name: salesman?.full_name ?? '—',
        };
      });

    return NextResponse.json({ orders });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('orders')
    .select('*, sites(site_code, name), profiles!orders_salesman_id_fkey(full_name)')
    .order('reported_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ orders: data ?? [] });
}

export async function POST(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active || actor.role !== 'owner') {
    return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
  }

  let body: { action?: string; order_id?: string; reason?: string; [key: string]: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const today = getIstToday();

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    if (body.action === 'verify') {
      const parsed = verifyOrderSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
      }
      const d = parsed.data;
      if (d.order_date > today) {
        return NextResponse.json({ error: 'Order date future me nahi ho sakti' }, { status: 400 });
      }
      const order = store.orders.find((o) => o.id === d.order_id);
      if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

      if (store.orders.some((o) => o.order_number === d.order_number && o.id !== d.order_id)) {
        return NextResponse.json({ error: 'Order number unique hona chahiye' }, { status: 400 });
      }
      if (store.orders.some((o) => o.site_id === order.site_id && o.status === 'verified')) {
        return NextResponse.json({ error: 'Is site ka first order pehle se verified hai' }, { status: 400 });
      }

      order.order_number = d.order_number;
      order.order_date = d.order_date;
      order.value_inr = d.value_inr;
      order.status = 'verified';
      order.verified_at = new Date().toISOString();

      const site = store.sites.find((s) => s.id === order.site_id);
      if (site) {
        site.status = 'won';
        site.milestone_5_order = true;
      }
      for (const fu of store.follow_ups) {
        if (fu.site_id === order.site_id && fu.status === 'open') {
          fu.status = 'cancelled';
        }
      }

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: d.order_date,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'order',
        entity_id: order.id,
        salesman_id: order.salesman_id,
        action: 'verify_order',
        remarks: `${site?.site_code ?? ''} Order #${d.order_number} verified (₹${d.value_inr})`,
        source: 'app',
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'reject' && body.order_id) {
      const order = store.orders.find((o) => o.id === body.order_id);
      if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
      order.status = 'rejected';
      order.rejection_reason = String(body.reason ?? 'Rejected by owner');
      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'order',
        entity_id: order.id,
        salesman_id: order.salesman_id,
        action: 'reject_order',
        remarks: order.rejection_reason,
        source: 'app',
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }

  const supabase = await createClient();
  if (body.action === 'verify') {
    const parsed = verifyOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
    }
    const d = parsed.data;
    const { error } = await supabase.rpc('rpc_verify_order', {
      p_order_id: d.order_id,
      p_order_number: d.order_number,
      p_order_date: d.order_date,
      p_value_inr: d.value_inr,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'reject' && body.order_id) {
    const { error } = await supabase.rpc('rpc_reject_order', {
      p_order_id: body.order_id,
      p_reason: String(body.reason ?? 'Rejected by owner'),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
