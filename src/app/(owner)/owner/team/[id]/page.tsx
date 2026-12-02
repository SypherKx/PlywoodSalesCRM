import Link from 'next/link';
import { addDays, format, parseISO } from 'date-fns';
import { notFound } from 'next/navigation';
import { requireOwnerProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { formatDisplayDate, getIstToday, isSundayIso } from '@/lib/dates';

export default async function OwnerTeamMemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireOwnerProfile();
  const { id } = await params;
  const today = getIstToday();

  const store = !isSupabaseConfigured() ? getLocalStore() : null;
  const member = store?.users.find((u) => u.id === id);
  if (!member) notFound();

  // Last 7 days day-by-day timeline
  const days = Array.from({ length: 7 }, (_, i) =>
    format(addDays(parseISO(today), -i), 'yyyy-MM-dd')
  );

  const memberLogs = (store?.activity_log ?? []).filter(
    (l) => l.salesman_id === id || l.actor_id === id
  );

  return (
    <div className="space-y-4">
      <Link href="/owner/team" className="text-sm font-medium text-[#1F6F5B]">
        ← Back to Team
      </Link>
      <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
        <h1 className="text-lg font-bold text-[#171A1F]">{member.full_name}</h1>
        <p className="text-xs text-[#626A75]">
          {member.role} · Phone: {member.phone ?? '—'} · Fuel: {member.fuel_enabled ? 'ON' : 'OFF'}
        </p>
      </div>

      <h2 className="text-sm font-bold text-[#171A1F]">7-Day Activity Timeline</h2>
      <div className="space-y-2">
        {days.map((d) => {
          const dayLogs = memberLogs.filter((l) => l.event_date === d);
          const sunday = isSundayIso(d);
          const noUpdateOnWorkingDay = !sunday && dayLogs.length === 0;
          return (
            <div
              key={d}
              className={`bg-white border rounded-[10px] p-3 ${
                noUpdateOnWorkingDay ? 'border-[#C92A2A]/50 bg-[#C92A2A]/5' : 'border-[#E3E6EA]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>
                  {formatDisplayDate(d)} {sunday ? '(Sunday Off)' : ''}
                </span>
                <span className={noUpdateOnWorkingDay ? 'text-[#C92A2A]' : 'text-[#626A75]'}>
                  {noUpdateOnWorkingDay ? 'No update on working day' : `${dayLogs.length} updates`}
                </span>
              </div>
              {dayLogs.map((l) => (
                <p key={l.id} className="text-xs text-[#626A75] mt-1">
                  • {l.action} {l.remarks ? `— ${l.remarks}` : ''}
                </p>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
