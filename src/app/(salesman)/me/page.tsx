import { requireActiveProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { LogoutButton } from '@/components/shared/LogoutButton';
import { SalesmanFuelClient } from '@/components/salesman/SalesmanFuelClient';
import { COPY } from '@/lib/copy';
import { formatDisplayDate, getIstToday } from '@/lib/dates';

export default async function SalesmanMePage() {
  const profile = await requireActiveProfile();
  const today = getIstToday();

  let myLogs: Array<{
    id: string;
    event_date: string;
    action: string;
    entity_type: string;
    remarks: string | null;
  }> = [];
  let fuelEntries: Array<{
    id: string;
    entry_date: string;
    day_type: string;
    start_km: number | null;
    end_km: number | null;
    amount_inr: number | null;
    has_issue: boolean;
  }> = [];
  let fuelPaid = 0;
  let calendarStatus = 'Not connected';

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    myLogs = store.activity_log
      .filter((l) => l.salesman_id === profile.id || l.actor_id === profile.id)
      .slice(0, 20);
    fuelEntries = store.fuel_entries.filter((e) => e.salesman_id === profile.id);
    fuelPaid = store.fuel_payments
      .filter((p) => p.salesman_id === profile.id)
      .reduce((acc, p) => acc + p.amount_inr, 0);
    const conn = store.calendar_connections.find((c) => c.user_id === profile.id);
    if (conn) calendarStatus = conn.status;
  } else {
    const supabase = await createClient();
    const [{ data: logs }, { data: fe }, { data: fp }, { data: cal }] = await Promise.all([
      supabase
        .from('activity_log')
        .select('id, event_date, action, entity_type, remarks')
        .order('server_time', { ascending: false })
        .limit(20),
      supabase.from('fuel_entries').select('*').eq('salesman_id', profile.id).order('entry_date', { ascending: false }),
      supabase.from('fuel_payments').select('amount_inr').eq('salesman_id', profile.id),
      supabase.rpc('rpc_get_my_calendar_status'),
    ]);
    myLogs = logs ?? [];
    fuelEntries = fe ?? [];
    fuelPaid = (fp ?? []).reduce((acc, r) => acc + Number(r.amount_inr ?? 0), 0);
    if (cal?.[0]?.status) calendarStatus = cal[0].status;
  }

  const validFuelTotal = fuelEntries
    .filter((e) => !e.has_issue && e.amount_inr !== null)
    .reduce((acc, e) => acc + Number(e.amount_inr ?? 0), 0);
  const hasProvisional = fuelEntries.some((e) => e.has_issue);
  const fuelBalance = validFuelTotal - fuelPaid;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-[#171A1F]">{profile.full_name}</h1>
          <p className="text-xs text-[#626A75]">
            Phone: {profile.phone ?? '—'} · Fuel: {profile.fuel_enabled ? 'ON' : 'OFF'}
          </p>
        </div>
        <LogoutButton />
      </div>

      <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#171A1F]">Google Calendar</p>
          <p className="text-xs text-[#626A75]">Status: {calendarStatus}</p>
        </div>
        <a
          href="/api/auth/google/connect"
          className="min-h-[44px] inline-flex items-center px-3 rounded-[10px] border border-[#1F6F5B] text-[#1F6F5B] text-xs font-semibold"
        >
          Connect
        </a>
      </div>

      {profile.fuel_enabled && (
        <SalesmanFuelClient
          todayIst={today}
          entries={fuelEntries}
          validFuelTotal={validFuelTotal}
          fuelPaid={fuelPaid}
          fuelBalance={fuelBalance}
          hasProvisional={hasProvisional}
        />
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-[#171A1F]">{COPY.activity.title}</h2>
        {myLogs.length === 0 ? (
          <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 text-sm text-[#626A75]">
            {COPY.activity.empty}
          </div>
        ) : (
          myLogs.map((row) => (
            <div key={row.id} className="bg-white border border-[#E3E6EA] rounded-[10px] p-3">
              <p className="text-sm font-medium text-[#171A1F]">
                {row.action} · {row.entity_type}
              </p>
              <p className="text-xs text-[#626A75]">
                {formatDisplayDate(row.event_date)} {row.remarks ? `· ${row.remarks}` : ''}
              </p>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
