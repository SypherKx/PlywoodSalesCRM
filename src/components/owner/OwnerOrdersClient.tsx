'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { COPY } from '@/lib/copy';
import { formatDisplayDate } from '@/lib/dates';

interface OrderRow {
  id: string;
  site_code: string;
  site_name: string;
  salesman_name: string;
  order_number: string | null;
  order_date: string | null;
  value_inr: number | null;
  status: string;
  rejection_reason: string | null;
}

export function OwnerOrdersClient({
  orders,
  todayIst,
}: {
  orders: OrderRow[];
  todayIst: string;
}) {
  const router = useRouter();
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState('');
  const [orderDate, setOrderDate] = useState(todayIst);
  const [valueInr, setValueInr] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const verify = async (orderId: string) => {
    setErr(null);
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'verify',
        order_id: orderId,
        order_number: orderNumber,
        order_date: orderDate,
        value_inr: Number(valueInr),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error ?? COPY.common.errorGeneric);
      return;
    }
    setVerifyingId(null);
    setOrderNumber('');
    setValueInr('');
    router.refresh();
  };

  const reject = async (orderId: string) => {
    const reason = window.prompt('Reject reason daalein:') ?? '';
    if (!reason.trim()) return;
    await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reject', order_id: orderId, reason }),
    });
    router.refresh();
  };

  return (
    <div className="space-y-3">
      {err && (
        <div className="rounded-[10px] bg-[#C92A2A]/10 text-[#C92A2A] px-3 py-2 text-sm">
          {err}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-6 text-sm text-[#626A75]">
          Abhi koi order report nahi hua hai.
        </div>
      ) : (
        orders.map((o) => (
          <div key={o.id} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[#171A1F]">
                  {o.site_code} · {o.site_name}
                </p>
                <p className="text-xs text-[#626A75]">
                  Salesman: {o.salesman_name} · Status: <strong className="uppercase">{o.status}</strong>
                </p>
              </div>
              {o.status === 'verified' && (
                <div className="text-right text-xs">
                  <p className="font-bold text-[#1F6F5B]">₹{(o.value_inr ?? 0).toLocaleString('en-IN')}</p>
                  <p className="text-[#626A75]">
                    #{o.order_number} · {formatDisplayDate(o.order_date)}
                  </p>
                </div>
              )}
            </div>

            {o.status === 'reported' && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setVerifyingId(verifyingId === o.id ? null : o.id)}
                  className="min-h-[40px] px-3 rounded-[8px] bg-[#1F6F5B] text-white text-xs font-semibold"
                >
                  {COPY.orders.verifyOrder}
                </button>
                <button
                  type="button"
                  onClick={() => reject(o.id)}
                  className="min-h-[40px] px-3 rounded-[8px] border border-[#C92A2A]/40 text-[#C92A2A] text-xs font-semibold"
                >
                  {COPY.common.reject}
                </button>
              </div>
            )}

            {verifyingId === o.id && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E3E6EA]">
                <input
                  placeholder={COPY.orders.orderNumber}
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
                />
                <input
                  type="date"
                  max={todayIst}
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
                />
                <input
                  type="number"
                  placeholder={COPY.orders.valueInr}
                  value={valueInr}
                  onChange={(e) => setValueInr(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
                />
                <button
                  type="button"
                  onClick={() => verify(o.id)}
                  className="min-h-[44px] rounded-[10px] bg-[#1F6F5B] text-white text-sm font-semibold"
                >
                  Confirm Verify
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
