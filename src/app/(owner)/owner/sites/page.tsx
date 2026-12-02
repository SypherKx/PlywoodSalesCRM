import { requireOwnerProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { computeLeadStage, computePlanningStatus } from '@/lib/domain/rules';
import { getIstToday } from '@/lib/dates';
import { OwnerSitesClient } from '@/components/owner/OwnerSitesClient';

export default async function OwnerSitesPage() {
  await requireOwnerProfile();
  const today = getIstToday();
  const store = !isSupabaseConfigured() ? getLocalStore() : null;

  const salesmen = (store?.users ?? [])
    .filter((u) => u.role === 'salesman' && u.is_active)
    .map((u) => ({ id: u.id, full_name: u.full_name }));

  const sites = (store?.sites ?? []).map((s) => {
    const fu = store!.follow_ups.find(
      (f) => f.site_id === s.id && f.kind === 'site_visit' && f.status === 'open'
    );
    const p = computePlanningStatus(fu?.due_date ?? null, today);
    const lead = computeLeadStage({
      m1: s.milestone_1_contact,
      m2: s.milestone_2_visit,
      m3: s.milestone_3_needs,
      m4: s.milestone_4_quote,
      m5: s.milestone_5_order,
    });
    const contacts = store!.site_contacts.filter((c) => c.site_id === s.id);
    const rep = store!.users.find((u) => u.id === s.assigned_to)?.full_name ?? 'To Assign';
    return {
      id: s.id,
      site_code: s.site_code,
      name: s.name,
      location: s.location,
      status: s.status,
      assigned_to: s.assigned_to,
      assigned_name: rep,
      planning_status: p.status,
      next_follow_up_date: fu?.due_date ?? null,
      lead_stage: lead.stage,
      progress_pct: lead.progressPct,
      remove_reason: s.remove_reason,
      removal_request_reason: s.removal_request_reason,
      missing_details: contacts.length === 0 || !s.construction_stage_id || s.is_name_temporary,
    };
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#171A1F]">All Sites ({sites.length})</h1>
      <OwnerSitesClient sites={sites} salesmen={salesmen} />
    </div>
  );
}
