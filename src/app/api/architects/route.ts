import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { computeArchitectHealth, getArchitectRepeatDays } from '@/lib/domain/rules';
import { getIstToday } from '@/lib/dates';

export async function GET() {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const today = getIstToday();
    const rows = store.architects
      .filter((a) => (actor.role === 'owner' ? true : a.assigned_to === actor.id))
      .map((a) => {
        const openVisit = store.follow_ups.find(
          (f) => f.architect_id === a.id && f.kind === 'architect_visit' && f.status === 'open'
        );
        const promisedActions = store.follow_ups.filter(
          (f) => f.architect_id === a.id && f.kind === 'promised_action'
        );
        const health = computeArchitectHealth({
          relationshipStatus: a.relationship_status,
          priority: a.priority,
          lastCompletedVisitDate: a.last_completed_visit_date,
          nextVisitDate: openVisit?.due_date ?? null,
          asOfDate: today,
          watchDays: store.settings.architect_watch_days,
        });
        return {
          ...a,
          repeat_days: getArchitectRepeatDays(a.priority),
          next_visit_date: openVisit?.due_date ?? null,
          health_status: health,
          promised_actions: promisedActions,
        };
      });

    return NextResponse.json({ architects: rows });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from('v_architects_health').select('*').order('name');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ architects: data ?? [] });
}

export async function POST(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    name?: string;
    type?: 'Architect' | 'Interior Designer' | 'Architect + Designer' | 'Design Studio';
    phone?: string | null;
    area?: string | null;
    priority?: 'A' | 'B' | 'C' | null;
    assigned_to?: string | null;
    remarks?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body.name?.trim()) {
    return NextResponse.json({ error: 'Architect ka naam daalein' }, { status: 400 });
  }

  const today = getIstToday();
  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const duplicate = store.architects.some(
      (a) =>
        a.name.toLowerCase() === body.name!.trim().toLowerCase() ||
        (body.phone && a.phone === body.phone)
    );
    const id = crypto.randomUUID();
    const assignedTo = actor.role === 'salesman' ? actor.id : body.assigned_to ?? null;
    const priority = actor.role === 'owner' ? body.priority ?? null : null;

    store.architects.unshift({
      id,
      name: body.name.trim(),
      type: body.type ?? 'Architect',
      phone: body.phone || null,
      area: body.area || null,
      priority,
      assigned_to: assignedTo,
      visit_with: null,
      relationship_status: 'ACTIVE',
      initial_visit_date: null,
      last_completed_visit_date: null,
      remarks: body.remarks || null,
    });

    store.activity_log.unshift({
      id: crypto.randomUUID(),
      server_time: new Date().toISOString(),
      event_date: today,
      actor_id: actor.id,
      actor_role: actor.role,
      entity_type: 'architect',
      entity_id: id,
      salesman_id: assignedTo,
      action: 'create_architect',
      remarks: body.name.trim(),
      source: 'app',
    });

    return NextResponse.json({ id, duplicate_warning: duplicate }, { status: 201 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('architects')
    .insert({
      name: body.name.trim(),
      type: body.type ?? 'Architect',
      phone: body.phone || null,
      area: body.area || null,
      priority: actor.role === 'owner' ? body.priority ?? null : null,
      assigned_to: actor.role === 'salesman' ? actor.id : body.assigned_to ?? null,
      remarks: body.remarks || null,
      created_by: actor.id,
    })
    .select('id')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ id: data.id }, { status: 201 });
}
