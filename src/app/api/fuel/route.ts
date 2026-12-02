import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { fuelEntrySchema, fuelPaymentSchema } from '@/lib/validation/crm';
import { evaluateFuelEntry } from '@/lib/domain/rules';
import { getIstToday } from '@/lib/dates';

export async function GET() {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const entries = store.fuel_entries.filter((e) =>
      actor.role === 'owner' ? true : e.salesman_id === actor.id
    );
    const payments = store.fuel_payments.filter((p) =>
      actor.role === 'owner' ? true : p.salesman_id === actor.id
    );
    return NextResponse.json({ entries, payments });
  }

  const supabase = await createClient();
  const [{ data: entries }, { data: payments }] = await Promise.all([
    supabase.from('fuel_entries').select('*').order('entry_date', { ascending: false }),
    supabase.from('fuel_payments').select('*').order('payment_date', { ascending: false }),
  ]);

  return NextResponse.json({ entries: entries ?? [], payments: payments ?? [] });
}

export async function POST(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { action?: string; salesman_id?: string; entry_id?: string; end_km?: number; reason?: string; [key: string]: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (body.action === 'submit_entry') {
    const parsed = fuelEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
    }
    const d = parsed.data;
    const targetSalesmanId = actor.role === 'owner' && body.salesman_id ? body.salesman_id : actor.id;
    if (actor.role === 'salesman' && !actor.fuel_enabled) {
      return NextResponse.json({ error: 'Fuel entry aapke liye enabled nahi hai' }, { status: 403 });
    }

    if (!isSupabaseConfigured()) {
      const store = getLocalStore();
      if (store.fuel_entries.some((e) => e.salesman_id === targetSalesmanId && e.entry_date === d.entry_date)) {
        return NextResponse.json({ error: 'Is tarikh ki entry pehle se hai' }, { status: 400 });
      }
      const prev = store.fuel_entries
        .filter((e) => e.salesman_id === targetSalesmanId && e.entry_date < d.entry_date && e.end_km !== null)
        .sort((a, b) => b.entry_date.localeCompare(a.entry_date))[0];

      const evalRes = evaluateFuelEntry({
        entryDate: d.entry_date,
        dayType: d.day_type,
        startKm: d.start_km ?? null,
        endKm: d.end_km ?? null,
        previousEndKm: prev?.end_km ?? null,
      });

      const id = crypto.randomUUID();
      store.fuel_entries.unshift({
        id,
        salesman_id: targetSalesmanId,
        entry_date: d.entry_date,
        day_type: d.day_type,
        start_km: d.start_km ?? null,
        end_km: d.end_km ?? null,
        km_total: evalRes.kmTotal,
        rate_per_km: evalRes.ratePerKm,
        amount_inr: evalRes.amountInr,
        has_issue: evalRes.hasIssue,
        issue_reasons: evalRes.issueReasons,
        correction_reason: null,
        remarks: d.remarks ?? null,
      });

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: d.entry_date,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'fuel_entry',
        entity_id: id,
        salesman_id: targetSalesmanId,
        action: 'submit_fuel_entry',
        remarks: `${d.entry_date}: ${d.day_type}${evalRes.hasIssue ? ' (Issue flagged)' : ` ₹${evalRes.amountInr}`}`,
        source: 'app',
      });
      return NextResponse.json({ ok: true, id, has_issue: evalRes.hasIssue }, { status: 201 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('rpc_submit_fuel_entry', {
      p_salesman_id: targetSalesmanId,
      p_entry_date: d.entry_date,
      p_day_type: d.day_type,
      p_start_km: d.start_km ?? null,
      p_end_km: d.end_km ?? null,
      p_remarks: d.remarks ?? null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, id: data }, { status: 201 });
  }

  if (body.action === 'complete_end_km' && body.entry_id) {
    const endKm = Number(body.end_km);
    if (!Number.isInteger(endKm) || endKm < 0) {
      return NextResponse.json({ error: 'Sahi End KM daalein' }, { status: 400 });
    }
    if (!isSupabaseConfigured()) {
      const store = getLocalStore();
      const entry = store.fuel_entries.find((e) => e.id === body.entry_id);
      if (!entry) return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
      if (actor.role === 'salesman' && (entry.salesman_id !== actor.id || !actor.fuel_enabled)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const evalRes = evaluateFuelEntry({
        entryDate: entry.entry_date,
        dayType: entry.day_type,
        startKm: entry.start_km,
        endKm,
        previousEndKm: null,
      });
      entry.end_km = endKm;
      entry.km_total = evalRes.kmTotal;
      entry.amount_inr = evalRes.amountInr;
      entry.has_issue = evalRes.hasIssue;
      entry.issue_reasons = evalRes.issueReasons;
      entry.correction_reason = body.reason ?? 'End KM added';

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: entry.entry_date,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'fuel_entry',
        entity_id: entry.id,
        salesman_id: entry.salesman_id,
        action: 'complete_fuel_end_km',
        remarks: `${entry.entry_date}: End KM ${endKm} (${entry.correction_reason})`,
        source: 'app',
      });
      return NextResponse.json({ ok: true });
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('rpc_complete_fuel_end_km', {
      p_entry_id: body.entry_id,
      p_end_km: endKm,
      p_reason: body.reason ?? 'End KM added',
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'add_payment') {
    if (actor.role !== 'owner') {
      return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
    }
    const parsed = fuelPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
    }
    const d = parsed.data;
    if (d.entry_type === 'adjustment' && !d.adjustment_reason) {
      return NextResponse.json({ error: 'Adjustment reason zaroori hai' }, { status: 400 });
    }

    if (!isSupabaseConfigured()) {
      const store = getLocalStore();
      const id = crypto.randomUUID();
      store.fuel_payments.unshift({
        id,
        salesman_id: d.salesman_id,
        payment_date: d.payment_date,
        amount_inr: d.amount_inr,
        entry_type: d.entry_type,
        mode: d.mode,
        reference: d.reference ?? null,
        adjustment_reason: d.adjustment_reason ?? null,
        remarks: d.remarks ?? null,
      });
      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: getIstToday(),
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'fuel_payment',
        entity_id: id,
        salesman_id: d.salesman_id,
        action: 'add_fuel_payment',
        remarks: `${d.entry_type}: ₹${d.amount_inr} (${d.mode})`,
        source: 'app',
      });
      return NextResponse.json({ ok: true, id }, { status: 201 });
    }

    const supabase = await createClient();
    const { error } = await supabase.from('fuel_payments').insert({
      salesman_id: d.salesman_id,
      payment_date: d.payment_date,
      amount_inr: d.amount_inr,
      entry_type: d.entry_type,
      mode: d.mode,
      reference: d.reference ?? null,
      adjustment_reason: d.adjustment_reason ?? null,
      remarks: d.remarks ?? null,
      created_by: actor.id,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
