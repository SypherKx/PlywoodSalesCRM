import { requireOwnerProfile } from '@/lib/auth/session';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { getIstToday } from '@/lib/dates';
import { OwnerFuelClient } from '@/components/owner/OwnerFuelClient';

export default async function OwnerFuelPage() {
  await requireOwnerProfile();
  const today = getIstToday();
  const store = !isSupabaseConfigured() ? getLocalStore() : null;

  const salesmen = (store?.users ?? [])
    .filter((u) => u.role === 'salesman')
    .map((u) => ({ id: u.id, full_name: u.full_name }));

  const entries = (store?.fuel_entries ?? []).map((e) => ({
    ...e,
    salesman_name: store!.users.find((u) => u.id === e.salesman_id)?.full_name ?? '—',
  }));

  const validExpense = entries
    .filter((e) => !e.has_issue && e.amount_inr !== null)
    .reduce((acc, e) => acc + (e.amount_inr ?? 0), 0);
  const totalPaid = (store?.fuel_payments ?? []).reduce((acc, p) => acc + p.amount_inr, 0);
  const closing = validExpense - totalPaid;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#171A1F]">Fuel Ledger &amp; Entries</h1>
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
          <p className="text-xs text-[#626A75]">Valid Expense</p>
          <p className="text-xl font-bold">₹{validExpense.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
          <p className="text-xs text-[#626A75]">Paid</p>
          <p className="text-xl font-bold">₹{totalPaid.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4">
          <p className="text-xs text-[#626A75]">Closing Due</p>
          <p className="text-xl font-bold text-[#1F6F5B]">₹{closing.toLocaleString('en-IN')}</p>
        </div>
      </div>
      <OwnerFuelClient entries={entries} salesmen={salesmen} todayIst={today} />
    </div>
  );
}
