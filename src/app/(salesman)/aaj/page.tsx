import { addDays, format, parseISO } from 'date-fns';
import { requireActiveProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { computeLeadStage, computePlanningStatus } from '@/lib/domain/rules';
import { formatDisplayDate, getIstToday } from '@/lib/dates';
import { SiteCard, type SiteCardData } from '@/components/salesman/SiteCard';
import { COPY } from '@/lib/copy';

export default async function SalesmanAajPage() {
  const profile = await requireActiveProfile();
  const today = getIstToday();
  const tomorrow = format(addDays(parseISO(today), 1), 'yyyy-MM-dd');
  const plus7 = format(addDays(parseISO(today), 7), 'yyyy-MM-dd');

  let siteCards: SiteCardData[] = [];
  let promisedActions: Array<{ id: string; title: string; due_date: string; architect_name: string }> = [];

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    siteCards = store.sites
      .filter((s) => s.status === 'active' && s.assigned_to === profile.id)
      .map((s) => {
        const openFu = store.follow_ups.find(
          (f) => f.site_id === s.id && f.kind === 'site_visit' && f.status === 'open'
        );
        const planning = computePlanningStatus(openFu?.due_date ?? null, today);
        const lead = computeLeadStage({
          m1: s.milestone_1_contact,
          m2: s.milestone_2_visit,
          m3: s.milestone_3_needs,
          m4: s.milestone_4_quote,
          m5: s.milestone_5_order,
        });
        const contacts = store.site_contacts.filter((c) => c.site_id === s.id);
        const firstPhone = contacts.find((c) => c.phone)?.phone ?? null;
        return {
          id: s.id,
          site_code: s.site_code,
          name: s.name,
          location: s.location,
          last_completed_visit_date: s.last_completed_visit_date,
          next_follow_up_date: openFu?.due_date ?? null,
          planning_status: planning.status,
          days_late: planning.daysLate,
          lead_stage: lead.stage,
          progress_pct: lead.progressPct,
          next_action: openFu?.title ?? null,
          phone: firstPhone,
          missing_details: contacts.length === 0 || !s.construction_stage_id,
        };
      });

    promisedActions = store.follow_ups
      .filter((f) => f.kind === 'promised_action' && f.status === 'open' && f.assigned_to === profile.id)
      .map((f) => ({
        id: f.id,
        title: f.title ?? 'Action',
        due_date: f.due_date,
        architect_name: store.architects.find((a) => a.id === f.architect_id)?.name ?? 'Architect',
      }));
  } else {
    const supabase = await createClient();
    const { data } = await supabase
      .from('v_sites_summary')
      .select('*')
      .eq('status', 'active')
      .eq('assigned_to', profile.id);
    siteCards = (data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.id),
      site_code: String(r.site_code),
      name: String(r.name),
      location: String(r.location),
      last_completed_visit_date: (r.last_completed_visit_date as string | null) ?? null,
      next_follow_up_date: (r.next_follow_up_date as string | null) ?? null,
      planning_status: r.planning_status as SiteCardData['planning_status'],
      days_late: Number(r.days_late ?? 0),
      lead_stage: String(r.lead_stage ?? 'New Lead'),
      progress_pct: Number(r.progress_pct ?? 0),
      next_action: null,
      phone: null,
    }));
  }

  const overdue = siteCards
    .filter((s) => s.planning_status === 'Overdue')
    .sort((a, b) => (a.next_follow_up_date ?? '').localeCompare(b.next_follow_up_date ?? ''));
  const aaj = siteCards.filter((s) => s.next_follow_up_date === today);
  const kal = siteCards.filter((s) => s.next_follow_up_date === tomorrow);
  const next7 = siteCards.filter(
    (s) => s.next_follow_up_date && s.next_follow_up_date > tomorrow && s.next_follow_up_date <= plus7
  );
  const needsPlan = siteCards.filter((s) => s.planning_status === 'Needs Planning');

  const buckets = [
    { label: COPY.aaj.overdue, items: overdue, color: 'text-[#e03131]' },
    { label: COPY.aaj.today, items: aaj, color: 'text-[#f08c00]' },
    { label: COPY.aaj.tomorrow, items: kal, color: 'text-[#1971c2]' },
    { label: COPY.aaj.next7Days, items: next7, color: 'text-[#1971c2]' },
    { label: `${COPY.aaj.needsPlanning} (${COPY.aaj.missingVisitHint})`, items: needsPlan, color: 'text-[#8c5a00]' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
      <div className="space-y-4">
        {buckets.map(
          (b) =>
            b.items.length > 0 && (
              <section key={b.label} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className={`text-sm font-bold ${b.color}`}>
                    {b.label} ({b.items.length})
                  </h2>
                </div>
                <div className="space-y-3">
                  {b.items.map((site) => (
                    <SiteCard key={site.id} site={site} />
                  ))}
                </div>
              </section>
            )
        )}

        {siteCards.length === 0 && (
          <div className="crm-card p-6 text-center text-sm text-[#495057]">
            {COPY.common.noData}
          </div>
        )}
      </div>

      <aside className="space-y-3">
        <div className="crm-card p-4">
          <p className="text-xs font-bold text-[#868e96] uppercase tracking-wide">
            Today · {formatDisplayDate(today)} (IST)
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[8px] bg-[#f2f4f7] p-2.5">
              <p className="text-xl font-bold text-[#e03131]">{overdue.length}</p>
              <p className="text-[11px] text-[#495057] font-bold">{COPY.aaj.overdue}</p>
            </div>
            <div className="rounded-[8px] bg-[#f2f4f7] p-2.5">
              <p className="text-xl font-bold text-[#f08c00]">{aaj.length}</p>
              <p className="text-[11px] text-[#495057] font-bold">{COPY.aaj.today}</p>
            </div>
            <div className="rounded-[8px] bg-[#fff9db] p-2.5">
              <p className="text-xl font-bold text-[#8c5a00]">{needsPlan.length}</p>
              <p className="text-[11px] text-[#8c5a00] font-bold">{COPY.aaj.needsPlanning}</p>
            </div>
          </div>
        </div>

        <div className="crm-card p-4 space-y-2.5">
          <h2 className="text-sm font-bold text-[#111315]">
            {COPY.aaj.promisedActions} ({promisedActions.length})
          </h2>
          {promisedActions.length === 0 ? (
            <p className="text-xs text-[#868e96]">No open promised actions.</p>
          ) : (
            promisedActions.map((pa) => (
              <div key={pa.id} className="rounded-[8px] bg-[#f2f4f7] p-2.5 text-xs">
                <p className="font-bold text-[#111315]">{pa.title}</p>
                <p className="text-[#495057] mt-0.5">
                  {pa.architect_name} · Due {formatDisplayDate(pa.due_date)}
                </p>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
