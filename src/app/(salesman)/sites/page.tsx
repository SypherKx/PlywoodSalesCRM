import Link from 'next/link';
import { requireActiveProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { computeLeadStage, computePlanningStatus } from '@/lib/domain/rules';
import { getIstToday } from '@/lib/dates';
import { SiteCard, type SiteCardData } from '@/components/salesman/SiteCard';
import { COPY } from '@/lib/copy';

export default async function SalesmanSitesPage() {
  const profile = await requireActiveProfile();
  const today = getIstToday();
  let sites: SiteCardData[] = [];

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    sites = store.sites
      .filter((s) => s.status !== 'removed' && s.assigned_to === profile.id)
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
          phone: contacts.find((c) => c.phone)?.phone ?? null,
          missing_details: contacts.length === 0 || !s.construction_stage_id,
        };
      });
  } else {
    const supabase = await createClient();
    const { data } = await supabase
      .from('v_sites_summary')
      .select('*')
      .neq('status', 'removed')
      .eq('assigned_to', profile.id);
    sites = (data ?? []).map((r: Record<string, unknown>) => ({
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-[#171A1F]">
          {COPY.sites.title} ({sites.length})
        </h1>
        <Link
          href="/sites/new"
          className="min-h-[44px] inline-flex items-center px-3 rounded-[10px] bg-[#1F6F5B] text-white text-sm font-semibold"
        >
          + {COPY.sites.addSite}
        </Link>
      </div>

      {sites.length === 0 ? (
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-6 text-sm text-[#626A75]">
          {COPY.common.noData}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {sites.map((site) => (
            <SiteCard key={site.id} site={site} />
          ))}
        </div>
      )}
    </div>
  );
}
