import { requireOwnerProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { COPY } from '@/lib/copy';
import { formatDisplayDate } from '@/lib/dates';

export default async function OwnerActivityPage() {
  await requireOwnerProfile();

  let logs: Array<{
    id: string;
    event_date: string;
    actor_role: string | null;
    entity_type: string;
    action: string;
    remarks: string | null;
    source: string;
  }> = [];

  if (!isSupabaseConfigured()) {
    logs = getLocalStore().activity_log.slice(0, 50);
  } else {
    const supabase = await createClient();
    const { data } = await supabase
      .from('activity_log')
      .select('id, server_time, event_date, actor_role, entity_type, action, remarks, source')
      .order('server_time', { ascending: false })
      .limit(50);
    logs = data ?? [];
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#171A1F]">{COPY.activity.title}</h1>
        <p className="text-sm text-[#626A75]">{COPY.activity.subtitle}</p>
      </div>

      {logs.length === 0 ? (
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-6 text-sm text-[#626A75]">
          {COPY.activity.empty}
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map((row) => (
            <div
              key={row.id}
              className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-semibold text-[#171A1F]">
                  {row.action} · <span className="text-[#626A75]">{row.entity_type}</span>
                </p>
                {row.remarks && <p className="text-sm text-[#626A75] mt-0.5">{row.remarks}</p>}
              </div>
              <div className="text-xs text-[#626A75]">
                {formatDisplayDate(row.event_date)} · {row.actor_role ?? 'system'} ({row.source})
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
