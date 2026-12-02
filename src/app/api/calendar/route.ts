import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';

export async function GET() {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const conn = store.calendar_connections.find((c) => c.user_id === actor.id) ?? null;
    const jobs = store.calendar_jobs.filter((j) => j.user_id === actor.id);
    return NextResponse.json({ connection: conn, jobs, scope: GOOGLE_CALENDAR_SCOPE });
  }

  const supabase = await createClient();
  const [{ data: connRows }, { data: jobs }] = await Promise.all([
    supabase.rpc('rpc_get_my_calendar_status'),
    supabase.from('calendar_jobs').select('id, follow_up_id, action, status, last_error, updated_at').order('updated_at', { ascending: false }).limit(20),
  ]);

  return NextResponse.json({
    connection: connRows?.[0] ?? null,
    jobs: jobs ?? [],
    scope: GOOGLE_CALENDAR_SCOPE,
  });
}
