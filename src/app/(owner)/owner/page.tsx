import Link from 'next/link';
import { addDays, format, parseISO } from 'date-fns';
import { requireOwnerProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { computePlanningStatus } from '@/lib/domain/rules';
import { getIstToday } from '@/lib/dates';
import { COPY } from '@/lib/copy';

export default async function OwnerOverviewPage() {
  await requireOwnerProfile();
  const today = getIstToday();
  const plus7 = format(addDays(parseISO(today), 7), 'yyyy-MM-dd');

  const metrics = {
    activeSites: 0,
    overdue: 0,
    dueToday: 0,
    needsPlanning: 0,
    next7Days: 0,
    unassigned: 0,
    visitsAndCallsToday: 0,
    expectedOrders: 0,
    awaitingVerification: 0,
    verifiedOrderValue: 0,
    fuelDue: 0,
    kmIssues: 0,
  };

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const active = store.sites.filter((s) => s.status === 'active');
    metrics.activeSites = active.length;
    metrics.unassigned = active.filter((s) => !s.assigned_to).length;

    for (const s of active) {
      const fu = store.follow_ups.find(
        (f) => f.site_id === s.id && f.kind === 'site_visit' && f.status === 'open'
      );
      const p = computePlanningStatus(fu?.due_date ?? null, today);
      if (p.status === 'Overdue') metrics.overdue += 1;
      else if (p.status === 'Due Today') metrics.dueToday += 1;
      else if (p.status === 'Needs Planning') metrics.needsPlanning += 1;
      if (fu && fu.due_date > today && fu.due_date <= plus7) metrics.next7Days += 1;
    }

    metrics.visitsAndCallsToday =
      store.visits.filter((v) => v.visit_date === today).length +
      store.calls.filter((c) => c.call_date === today).length;
    metrics.expectedOrders = store.expected_orders.filter((e) => e.status === 'open').length;
    metrics.awaitingVerification = store.orders.filter((o) => o.status === 'reported').length;
    metrics.verifiedOrderValue = store.orders
      .filter((o) => o.status === 'verified')
      .reduce((acc, o) => acc + (o.value_inr ?? 0), 0);

    const validFuel = store.fuel_entries
      .filter((e) => !e.has_issue && e.amount_inr !== null)
      .reduce((acc, e) => acc + (e.amount_inr ?? 0), 0);
    const paidFuel = store.fuel_payments.reduce((acc, p) => acc + p.amount_inr, 0);
    metrics.fuelDue = validFuel - paidFuel;
    metrics.kmIssues = store.fuel_entries.filter((e) => e.has_issue).length;
  } else {
    const supabase = await createClient();
    const [{ data: sites }, { data: orders }, { data: fuel }, { data: payments }] = await Promise.all([
      supabase.from('v_sites_summary').select('status, assigned_to, planning_status, next_follow_up_date').eq('status', 'active'),
      supabase.from('orders').select('status, value_inr'),
      supabase.from('fuel_entries').select('has_issue, amount_inr'),
      supabase.from('fuel_payments').select('amount_inr'),
    ]);

    const active = sites ?? [];
    metrics.activeSites = active.length;
    metrics.unassigned = active.filter((s) => !s.assigned_to).length;
    metrics.overdue = active.filter((s) => s.planning_status === 'Overdue').length;
    metrics.dueToday = active.filter((s) => s.planning_status === 'Due Today').length;
    metrics.needsPlanning = active.filter((s) => s.planning_status === 'Needs Planning').length;
    metrics.next7Days = active.filter(
      (s) => s.next_follow_up_date && s.next_follow_up_date > today && s.next_follow_up_date <= plus7
    ).length;

    metrics.awaitingVerification = (orders ?? []).filter((o) => o.status === 'reported').length;
    metrics.verifiedOrderValue = (orders ?? [])
      .filter((o) => o.status === 'verified')
      .reduce((acc, o) => acc + Number(o.value_inr ?? 0), 0);
    const validFuel = (fuel ?? [])
      .filter((f) => !f.has_issue && f.amount_inr !== null)
      .reduce((acc, f) => acc + Number(f.amount_inr ?? 0), 0);
    const paid = (payments ?? []).reduce((acc, p) => acc + Number(p.amount_inr ?? 0), 0);
    metrics.fuelDue = validFuel - paid;
    metrics.kmIssues = (fuel ?? []).filter((f) => f.has_issue).length;
  }

  const tiles = [
    { label: 'Active Sites', val: metrics.activeSites, href: '/owner/sites', tone: 'text-[#111315]' },
    { label: 'Overdue', val: metrics.overdue, href: '/owner/queue', tone: 'text-[#e03131]' },
    { label: 'Due Today', val: metrics.dueToday, href: '/owner/queue', tone: 'text-[#f08c00]' },
    { label: 'Needs Planning', val: metrics.needsPlanning, href: '/owner/queue', tone: 'text-[#8c5a00]' },
    { label: 'Next 7 Days', val: metrics.next7Days, href: '/owner/queue', tone: 'text-[#1971c2]' },
    { label: 'Unassigned', val: metrics.unassigned, href: '/owner/sites', tone: 'text-[#f08c00]' },
    { label: 'Visits + Calls Today', val: metrics.visitsAndCallsToday, href: '/owner/activity', tone: 'text-[#30a83c]' },
    { label: 'Expected Orders', val: metrics.expectedOrders, href: '/owner/orders', tone: 'text-[#7048e8]' },
    { label: 'Awaiting Verification', val: metrics.awaitingVerification, href: '/owner/orders', tone: 'text-[#f08c00]' },
    { label: 'Verified Order Value', val: `₹${metrics.verifiedOrderValue.toLocaleString('en-IN')}`, href: '/owner/orders', tone: 'text-[#30a83c]' },
    { label: 'Fuel Due', val: `₹${metrics.fuelDue.toLocaleString('en-IN')}`, href: '/owner/fuel', tone: 'text-[#111315]' },
    { label: 'KM Issues', val: metrics.kmIssues, href: '/owner/fuel', tone: 'text-[#e03131]' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[#111315]">{COPY.navOwner.overview}</h1>
          <p className="text-xs font-medium text-[#495057]">Control Room Snapshot (IST {today})</p>
        </div>
        <Link href="/owner/queue" className="min-h-[40px] px-4 inline-flex items-center btn-primary-pill">
          Open Visit Queue
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="crm-card p-4 block">
            <p className="text-xs font-medium text-[#495057]">{t.label}</p>
            <p className={`text-2xl font-bold mt-1 ${t.tone}`}>{t.val}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
