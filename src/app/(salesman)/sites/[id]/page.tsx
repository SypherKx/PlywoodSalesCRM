import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireActiveProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { formatDisplayDate, getIstToday } from '@/lib/dates';
import { LogActivityClient } from '@/components/salesman/LogActivityClient';
import { COPY } from '@/lib/copy';

export default async function SiteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await requireActiveProfile();
  const { id } = await params;
  const today = getIstToday();

  let site: {
    id: string;
    site_code: string;
    name: string;
    location: string;
    landmark: string | null;
    status: string;
    construction_stage_id: string | null;
    last_completed_visit_date: string | null;
    remarks: string | null;
  } | null = null;
  let stages: Array<{ id: string; name: string }> = [];
  let contacts: Array<{ id: string; role: string; name: string; phone: string | null }> = [];
  let hasOpenFollowUp = false;
  let timeline: Array<{ id: string; event_date: string; action: string; remarks: string | null }> = [];

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const found = store.sites.find((s) => s.id === id);
    if (!found) notFound();
    if (profile.role === 'salesman' && found.assigned_to !== profile.id) notFound();
    site = found;
    stages = store.stages;
    contacts = store.site_contacts.filter((c) => c.site_id === id);
    hasOpenFollowUp = store.follow_ups.some(
      (f) => f.site_id === id && f.kind === 'site_visit' && f.status === 'open'
    );
    timeline = store.activity_log
      .filter((l) => l.entity_id === id)
      .slice(0, 20);
  } else {
    const supabase = await createClient();
    const [{ data: s }, { data: st }, { data: ct }, { data: fu }, { data: logs }] =
      await Promise.all([
        supabase.from('sites').select('*').eq('id', id).maybeSingle(),
        supabase.from('construction_stages').select('id, name').order('sort_order'),
        supabase.from('site_contacts').select('id, role, name, phone').eq('site_id', id),
        supabase
          .from('follow_ups')
          .select('id')
          .eq('site_id', id)
          .eq('kind', 'site_visit')
          .eq('status', 'open')
          .maybeSingle(),
        supabase
          .from('activity_log')
          .select('id, event_date, action, remarks')
          .eq('entity_id', id)
          .order('server_time', { ascending: false })
          .limit(20),
      ]);
    if (!s) notFound();
    site = s;
    stages = st ?? [];
    contacts = ct ?? [];
    hasOpenFollowUp = Boolean(fu);
    timeline = logs ?? [];
  }

  if (!site) notFound();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link href="/aaj" className="text-sm font-medium text-[#1F6F5B]">
          ← {COPY.common.back}
        </Link>
        <span className="text-xs font-semibold text-[#626A75]">{site.site_code}</span>
      </div>

      <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-2">
        <h1 className="text-lg font-bold text-[#171A1F]">{site.name}</h1>
        <p className="text-sm text-[#626A75]">
          {site.location} {site.landmark ? `· ${site.landmark}` : ''}
        </p>
        <p className="text-xs text-[#626A75]">
          Last completed visit: <strong>{formatDisplayDate(site.last_completed_visit_date)}</strong> · Status: {site.status}
        </p>
        {site.remarks && <p className="text-xs text-[#171A1F] bg-[#F1F3F5] p-2 rounded">{site.remarks}</p>}

        {contacts.length > 0 && (
          <div className="pt-2 border-t border-[#E3E6EA] space-y-1">
            {contacts.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs">
                <span>
                  <strong className="uppercase">{c.role}</strong>: {c.name}
                </span>
                {c.phone && (
                  <a href={`tel:${c.phone}`} className="text-[#1F6F5B] font-semibold">
                    {c.phone}
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <LogActivityClient
        siteId={site.id}
        todayIst={today}
        stages={stages}
        defaultStageId={site.construction_stage_id}
        hasOpenFollowUp={hasOpenFollowUp}
      />

      <section className="space-y-2">
        <h2 className="text-sm font-bold text-[#171A1F]">Site Timeline</h2>
        {timeline.length === 0 ? (
          <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 text-xs text-[#626A75]">
            {COPY.activity.empty}
          </div>
        ) : (
          timeline.map((t) => (
            <div key={t.id} className="bg-white border border-[#E3E6EA] rounded-[10px] p-3 text-xs">
              <p className="font-semibold text-[#171A1F]">{t.action}</p>
              <p className="text-[#626A75]">
                {formatDisplayDate(t.event_date)} {t.remarks ? `· ${t.remarks}` : ''}
              </p>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
