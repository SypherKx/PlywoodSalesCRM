import { requireOwnerProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { computeArchitectHealth } from '@/lib/domain/rules';
import { getIstToday } from '@/lib/dates';
import { OwnerArchitectsClient } from '@/components/owner/OwnerArchitectsClient';

export default async function OwnerArchitectsPage() {
  await requireOwnerProfile();
  const today = getIstToday();
  const monthPrefix = today.slice(0, 7);
  const store = !isSupabaseConfigured() ? getLocalStore() : null;

  const salesmen = (store?.users ?? [])
    .filter((u) => u.role === 'salesman' && u.is_active)
    .map((u) => ({ id: u.id, full_name: u.full_name }));

  const architects = (store?.architects ?? []).map((a) => {
    const openFu = store!.follow_ups.find(
      (f) => f.architect_id === a.id && f.kind === 'architect_visit' && f.status === 'open'
    );
    const health = computeArchitectHealth({
      relationshipStatus: a.relationship_status,
      priority: a.priority,
      lastCompletedVisitDate: a.last_completed_visit_date,
      nextVisitDate: openFu?.due_date ?? null,
      asOfDate: today,
      watchDays: store!.settings.architect_watch_days,
    });
    return {
      ...a,
      assigned_name: store!.users.find((u) => u.id === a.assigned_to)?.full_name ?? 'Unassigned',
      health_status: health,
      next_visit_date: openFu?.due_date ?? null,
    };
  });

  const activeAssigned = architects.filter(
    (a) => a.relationship_status === 'ACTIVE' && a.assigned_to !== null
  );
  const visitedThisMonth = activeAssigned.filter(
    (a) => a.last_completed_visit_date?.startsWith(monthPrefix)
  );
  const coveragePct =
    activeAssigned.length > 0
      ? Math.round((visitedThisMonth.length / activeAssigned.length) * 100)
      : 0;
  const completedMeetingsThisMonth = (store?.meetings ?? []).filter(
    (m) => m.outcome !== 'no_meeting' && m.meeting_date.startsWith(monthPrefix)
  ).length;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#171A1F]">Architects Action Centre</h1>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
          <p className="text-xs text-[#626A75]">Active Assigned</p>
          <p className="text-2xl font-bold">{activeAssigned.length}</p>
        </div>
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
          <p className="text-xs text-[#626A75]">Coverage This Month</p>
          <p className="text-2xl font-bold text-[#1F6F5B]">{coveragePct}%</p>
        </div>
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
          <p className="text-xs text-[#626A75]">Completed Meetings</p>
          <p className="text-2xl font-bold">{completedMeetingsThisMonth}</p>
        </div>
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
          <p className="text-xs text-[#626A75]">At Risk / Needs Setup</p>
          <p className="text-2xl font-bold text-[#C92A2A]">
            {architects.filter((a) => a.health_status === 'At Risk' || a.health_status === 'Needs Setup').length}
          </p>
        </div>
      </div>
      <OwnerArchitectsClient architects={architects} salesmen={salesmen} />
    </div>
  );
}
