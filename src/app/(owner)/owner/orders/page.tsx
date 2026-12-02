import { requireOwnerProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { getIstToday } from '@/lib/dates';
import { OwnerOrdersClient } from '@/components/owner/OwnerOrdersClient';

export default async function OwnerOrdersPage() {
  await requireOwnerProfile();
  const today = getIstToday();
  const store = !isSupabaseConfigured() ? getLocalStore() : null;

  const orders = (store?.orders ?? []).map((o) => {
    const site = store!.sites.find((s) => s.id === o.site_id);
    const salesman = store!.users.find((u) => u.id === o.salesman_id);
    return {
      ...o,
      site_code: site?.site_code ?? '—',
      site_name: site?.name ?? '—',
      salesman_name: salesman?.full_name ?? '—',
    };
  });

  const salesmen = (store?.users ?? []).filter((u) => u.role === 'salesman');
  const conversionRows = salesmen.map((s) => {
    const assigned = (store?.sites ?? []).filter((st) => st.assigned_to === s.id).length;
    const reported = orders.filter((o) => o.salesman_id === s.id).length;
    const verified = orders.filter((o) => o.salesman_id === s.id && o.status === 'verified');
    const verifiedVal = verified.reduce((acc, o) => acc + (o.value_inr ?? 0), 0);
    const awaiting = orders.filter((o) => o.salesman_id === s.id && o.status === 'reported').length;
    const pct = assigned > 0 ? Math.round((verified.length / assigned) * 100) : 0;
    return { id: s.id, name: s.full_name, assigned, reported, verified: verified.length, pct, verifiedVal, awaiting };
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-[#171A1F]">Orders &amp; Conversion Report</h1>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {conversionRows.map((c) => (
          <div key={c.id} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
            <p className="font-bold text-sm text-[#171A1F]">{c.name}</p>
            <p className="text-xs text-[#626A75] mt-1">
              Assigned: {c.assigned} · Reported: {c.reported} · Verified: {c.verified} ({c.pct}%) · Awaiting: {c.awaiting}
            </p>
            <p className="text-sm font-semibold text-[#1F6F5B] mt-1">
              Verified Value: ₹{c.verifiedVal.toLocaleString('en-IN')}
            </p>
          </div>
        ))}
      </section>

      <OwnerOrdersClient orders={orders} todayIst={today} />
    </div>
  );
}
