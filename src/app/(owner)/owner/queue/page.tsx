import Link from 'next/link';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { requireOwnerProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { computePlanningStatus } from '@/lib/domain/rules';
import { formatDisplayDate, getIstToday } from '@/lib/dates';

export default async function OwnerQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ salesman?: string; range?: string }>;
}) {
  await requireOwnerProfile();
  const { salesman = 'all', range = 'today' } = await searchParams;
  const today = getIstToday();
  const weekStart = format(startOfWeek(parseISO(today), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const weekEnd = format(addDays(parseISO(weekStart), 6), 'yyyy-MM-dd');

  const store = !isSupabaseConfigured() ? getLocalStore() : null;
  const salesmen = store ? store.users.filter((u) => u.role === 'salesman') : [];

  const queueItems = (store?.sites ?? [])
    .filter((s) => s.status === 'active')
    .filter((s) => (salesman === 'all' ? true : s.assigned_to === salesman))
    .map((s) => {
      const fu = store!.follow_ups.find(
        (f) => f.site_id === s.id && f.kind === 'site_visit' && f.status === 'open'
      );
      const p = computePlanningStatus(fu?.due_date ?? null, today);
      const rep = store!.users.find((u) => u.id === s.assigned_to)?.full_name ?? 'Unassigned';
      return {
        id: s.id,
        site_code: s.site_code,
        name: s.name,
        location: s.location,
        rep,
        due_date: fu?.due_date ?? null,
        status: p.status,
        days_late: p.daysLate,
      };
    })
    .filter((item) => {
      if (range === 'week') {
        return (
          item.status === 'Overdue' ||
          item.status === 'Needs Planning' ||
          (item.due_date !== null && item.due_date >= weekStart && item.due_date <= weekEnd)
        );
      }
      return item.status === 'Overdue' || item.status === 'Due Today' || item.status === 'Needs Planning';
    })
    .sort((a, b) => {
      const order = { Overdue: 0, 'Needs Planning': 1, 'Due Today': 2, Upcoming: 3 };
      return order[a.status] - order[b.status];
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#171A1F]">Visit Queue</h1>
          <p className="text-xs text-[#626A75]">
            {range === 'week' ? `Full Week (${weekStart} to ${weekEnd})` : `Today (${today})`} · Overdue &amp; missing visits first
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href={`/owner/queue?salesman=${salesman}&range=today`}
            className={`px-3 py-2 rounded-[10px] border font-medium ${range === 'today' ? 'bg-[#1F6F5B] text-white border-[#1F6F5B]' : 'bg-white border-[#E3E6EA]'}`}
          >
            Today
          </Link>
          <Link
            href={`/owner/queue?salesman=${salesman}&range=week`}
            className={`px-3 py-2 rounded-[10px] border font-medium ${range === 'week' ? 'bg-[#1F6F5B] text-white border-[#1F6F5B]' : 'bg-white border-[#E3E6EA]'}`}
          >
            Full Week (Mon–Sun)
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <Link
          href={`/owner/queue?salesman=all&range=${range}`}
          className={`px-3 py-1.5 rounded-full border ${salesman === 'all' ? 'bg-[#171A1F] text-white' : 'bg-white border-[#E3E6EA]'}`}
        >
          All Salesmen
        </Link>
        {salesmen.map((u) => (
          <Link
            key={u.id}
            href={`/owner/queue?salesman=${u.id}&range=${range}`}
            className={`px-3 py-1.5 rounded-full border ${salesman === u.id ? 'bg-[#171A1F] text-white' : 'bg-white border-[#E3E6EA]'}`}
          >
            {u.full_name}
          </Link>
        ))}
      </div>

      <div className="space-y-2">
        {queueItems.length === 0 ? (
          <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-6 text-sm text-[#626A75]">
            Is filter me koi visit pending nahi hai.
          </div>
        ) : (
          queueItems.map((item) => (
            <div key={item.id} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#171A1F]">
                  {item.site_code} · {item.name}
                </p>
                <p className="text-xs text-[#626A75]">
                  {item.location} · Salesman: {item.rep}
                </p>
              </div>
              <div className="text-right text-xs">
                <span className="font-semibold text-[#171A1F]">{item.status}</span>
                <p className="text-[#626A75]">{formatDisplayDate(item.due_date)}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
