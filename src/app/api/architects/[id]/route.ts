import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { addDays, format, parseISO } from 'date-fns';
import { getCurrentProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { logMeetingSchema, promisedActionSchema } from '@/lib/validation/crm';
import { getArchitectRepeatDays } from '@/lib/domain/rules';
import { getIstToday, nextWorkingDayIso } from '@/lib/dates';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: architectId } = await context.params;
  let body: { type?: string; [key: string]: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const today = getIstToday();

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const arch = store.architects.find((a) => a.id === architectId);
    if (!arch) return NextResponse.json({ error: 'Architect not found' }, { status: 404 });
    if (actor.role === 'salesman' && arch.assigned_to !== actor.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (body.type === 'meeting') {
      const parsed = logMeetingSchema.safeParse({ ...body, architect_id: architectId });
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
      }
      const d = parsed.data;
      store.meetings.unshift({
        id: crypto.randomUUID(),
        architect_id: architectId,
        visited_by: actor.id,
        accompanied_by: d.accompanied_by ?? null,
        meeting_date: d.meeting_date,
        outcome: d.outcome,
        discussion: d.discussion ?? null,
      });

      // "No Meeting" is NOT a completed meeting
      if (d.outcome !== 'no_meeting') {
        if (!arch.last_completed_visit_date || d.meeting_date > arch.last_completed_visit_date) {
          arch.last_completed_visit_date = d.meeting_date;
        }
        const openFu = store.follow_ups.find(
          (f) => f.architect_id === architectId && f.kind === 'architect_visit' && f.status === 'open'
        );
        if (openFu) {
          openFu.status = 'done';
          openFu.completed_at = new Date().toISOString();
        }
        const repeatDays = getArchitectRepeatDays(arch.priority) ?? 30;
        const autoNext = nextWorkingDayIso(
          format(addDays(parseISO(d.meeting_date), repeatDays), 'yyyy-MM-dd')
        );
        const nextDate = d.next_date || autoNext;
        if (arch.assigned_to) {
          store.follow_ups.push({
            id: crypto.randomUUID(),
            kind: 'architect_visit',
            site_id: null,
            architect_id: architectId,
            assigned_to: arch.assigned_to,
            title: 'Routine Architect Visit',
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
      }

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: d.meeting_date,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'architect',
        entity_id: architectId,
        salesman_id: arch.assigned_to,
        action: 'log_architect_meeting',
        remarks: `${arch.name}: ${d.outcome}`,
        source: 'app',
      });

      return NextResponse.json({ ok: true });
    }

    if (body.type === 'promised_action') {
      const parsed = promisedActionSchema.safeParse({ ...body, architect_id: architectId });
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid' }, { status: 400 });
      }
      const d = parsed.data;
      store.follow_ups.push({
        id: crypto.randomUUID(),
        kind: 'promised_action',
        site_id: null,
        architect_id: architectId,
        assigned_to: arch.assigned_to ?? actor.id,
        title: d.title,
        due_date: d.due_date,
        due_time: null,
        certainty: 'confirmed',
        source: 'manual',
        status: 'open',
        previous_id: null,
        reason: null,
        completed_at: null,
      });

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'promised_action',
        entity_id: architectId,
        salesman_id: arch.assigned_to,
        action: 'create_promised_action',
        next_follow_up_date: d.due_date,
        remarks: `${arch.name}: ${d.title}`,
        source: 'app',
      });

      return NextResponse.json({ ok: true });
    }

    if (body.type === 'complete_promised_action' && typeof body.follow_up_id === 'string') {
      const fu = store.follow_ups.find(
        (f) => f.id === body.follow_up_id && f.architect_id === architectId && f.kind === 'promised_action'
      );
      if (!fu) return NextResponse.json({ error: 'Action not found' }, { status: 404 });
      fu.status = 'done';
      fu.completed_at = new Date().toISOString();

      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'promised_action',
        entity_id: architectId,
        salesman_id: arch.assigned_to,
        action: 'complete_promised_action',
        remarks: `${arch.name}: ${fu.title ?? 'Action'} done`,
        source: 'app',
      });

      return NextResponse.json({ ok: true });
    }

    if (body.type === 'owner_setup') {
      if (actor.role !== 'owner') {
        return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
      }
      if (body.priority === 'A' || body.priority === 'B' || body.priority === 'C' || body.priority === null) {
        arch.priority = body.priority;
      }
      if (typeof body.assigned_to === 'string' || body.assigned_to === null) {
        arch.assigned_to = body.assigned_to;
      }
      if (
        body.relationship_status === 'ACTIVE' ||
        body.relationship_status === 'PAUSED' ||
        body.relationship_status === 'ARCHIVED'
      ) {
        arch.relationship_status = body.relationship_status;
      }
      store.activity_log.unshift({
        id: crypto.randomUUID(),
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: actor.id,
        actor_role: actor.role,
        entity_type: 'architect',
        entity_id: architectId,
        salesman_id: arch.assigned_to,
        action: 'update_architect_setup',
        remarks: `${arch.name}: Priority ${arch.priority ?? 'None'}, Status ${arch.relationship_status}`,
        source: 'app',
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }

  return NextResponse.json({ error: 'Supabase architect RPCs ready in Phase 4 migration' }, { status: 501 });
}
