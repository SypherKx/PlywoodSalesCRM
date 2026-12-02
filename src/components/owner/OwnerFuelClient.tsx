'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { COPY } from '@/lib/copy';
import { formatDisplayDate } from '@/lib/dates';

interface FuelEntryRow {
  id: string;
  salesman_name: string;
  entry_date: string;
  day_type: string;
  start_km: number | null;
  end_km: number | null;
  km_total: number | null;
  rate_per_km: number;
  amount_inr: number | null;
  has_issue: boolean;
  issue_reasons: string[];
}

export function OwnerFuelClient({
  entries,
  salesmen,
  todayIst,
}: {
  entries: FuelEntryRow[];
  salesmen: Array<{ id: string; full_name: string }>;
  todayIst: string;
}) {
  const router = useRouter();
  const [salesmanId, setSalesmanId] = useState(salesmen[0]?.id ?? '');
  const [paymentDate, setPaymentDate] = useState(todayIst);
  const [amount, setAmount] = useState('');
  const [entryType, setEntryType] = useState<'payment' | 'adjustment'>('payment');
  const [mode, setMode] = useState<'cash' | 'upi' | 'other'>('upi');
  const [adjReason, setAdjReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const addPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/fuel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'add_payment',
        salesman_id: salesmanId,
        payment_date: paymentDate,
        amount_inr: Number(amount),
        entry_type: entryType,
        mode,
        adjustment_reason: adjReason || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? COPY.common.errorGeneric);
      return;
    }
    setAmount('');
    setAdjReason('');
    setMsg('Payment / adjustment saved!');
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <form onSubmit={addPayment} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={salesmanId}
          onChange={(e) => setSalesmanId(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
        >
          {salesmen.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={paymentDate}
          onChange={(e) => setPaymentDate(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        />
        <input
          type="number"
          required
          placeholder="Amount (₹)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        />
        <select
          value={entryType}
          onChange={(e) => setEntryType(e.target.value as 'payment' | 'adjustment')}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
        >
          <option value="payment">Payment</option>
          <option value="adjustment">Adjustment</option>
        </select>
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as 'cash' | 'upi' | 'other')}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
        >
          <option value="upi">UPI</option>
          <option value="cash">Cash</option>
          <option value="other">Other</option>
        </select>
        <button
          type="submit"
          className="min-h-[44px] rounded-[10px] bg-[#1F6F5B] text-white text-sm font-semibold"
        >
          {COPY.fuel.addPayment}
        </button>
        {entryType === 'adjustment' && (
          <input
            required
            placeholder="Adjustment reason (required)"
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
            className="sm:col-span-3 min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
        )}
        {msg && <p className="sm:col-span-3 text-xs text-[#1F6F5B] font-medium">{msg}</p>}
      </form>

      <div className="space-y-2">
        {entries.map((e) => (
          <div
            key={e.id}
            className={`bg-white border rounded-[10px] p-4 flex items-center justify-between ${
              e.has_issue ? 'border-[#C92A2A]/40' : 'border-[#E3E6EA]'
            }`}
          >
            <div>
              <p className="text-sm font-bold text-[#171A1F]">
                {e.salesman_name} · {formatDisplayDate(e.entry_date)} ({e.day_type})
              </p>
              <p className="text-xs text-[#626A75]">
                KM: {e.start_km ?? '—'} → {e.end_km ?? '—'} ({e.km_total ?? '—'} km @ ₹{e.rate_per_km})
              </p>
              {e.has_issue && (
                <p className="text-xs text-[#C92A2A] font-medium">
                  Issue: {e.issue_reasons.join(', ')} (excluded from totals)
                </p>
              )}
            </div>
            <div className="text-sm font-bold text-[#1F6F5B]">
              {e.has_issue ? 'Provisional' : `₹${e.amount_inr ?? 0}`}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
