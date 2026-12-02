'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { COPY } from '@/lib/copy';
import { formatDisplayDate } from '@/lib/dates';

interface FuelEntryItem {
  id: string;
  entry_date: string;
  day_type: string;
  start_km: number | null;
  end_km: number | null;
  amount_inr: number | null;
  has_issue: boolean;
}

export function SalesmanFuelClient({
  todayIst,
  entries,
  validFuelTotal,
  fuelPaid,
  fuelBalance,
  hasProvisional,
}: {
  todayIst: string;
  entries: FuelEntryItem[];
  validFuelTotal: number;
  fuelPaid: number;
  fuelBalance: number;
  hasProvisional: boolean;
}) {
  const router = useRouter();
  const [entryDate, setEntryDate] = useState(todayIst);
  const [dayType, setDayType] = useState<'working' | 'holiday' | 'leave' | 'absent' | 'no_travel'>('working');
  const [startKm, setStartKm] = useState('');
  const [endKm, setEndKm] = useState('');
  const [remarks, setRemarks] = useState('');
  const [missingEndId, setMissingEndId] = useState<string | null>(null);
  const [missingEndVal, setMissingEndVal] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const submitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/fuel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'submit_entry',
        entry_date: entryDate,
        day_type: dayType,
        start_km: startKm ? Number(startKm) : null,
        end_km: endKm ? Number(endKm) : null,
        remarks: remarks || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? COPY.common.errorGeneric);
      return;
    }
    setStartKm('');
    setEndKm('');
    setRemarks('');
    setMsg(data.has_issue ? 'Entry saved with reading issue (flagged).' : 'Fuel entry saved!');
    router.refresh();
  };

  const completeEndKm = async (entryId: string) => {
    const res = await fetch('/api/fuel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'complete_end_km',
        entry_id: entryId,
        end_km: Number(missingEndVal),
        reason: 'End KM completed by salesman',
      }),
    });
    if (res.ok) {
      setMissingEndId(null);
      setMissingEndVal('');
      router.refresh();
    }
  };

  return (
    <section className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#171A1F]">{COPY.fuel.title}</h2>
        <span className="text-xs font-semibold text-[#1F6F5B]">
          Due: ₹{fuelBalance} {hasProvisional ? '(Provisional)' : ''}
        </span>
      </div>
      <p className="text-xs text-[#626A75]">
        Valid Expense: ₹{validFuelTotal} · Paid: ₹{fuelPaid}
      </p>
      {hasProvisional && <p className="text-xs text-[#B76E00]">{COPY.fuel.provisionalNote}</p>}
      {msg && <p className="text-xs text-[#1F6F5B] font-medium">{msg}</p>}

      <form onSubmit={submitEntry} className="space-y-2 pt-2 border-t border-[#E3E6EA]">
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <select
            value={dayType}
            onChange={(e) => setDayType(e.target.value as typeof dayType)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
          >
            <option value="working">Working</option>
            <option value="no_travel">No Travel</option>
            <option value="holiday">Holiday</option>
            <option value="leave">Leave</option>
            <option value="absent">Absent</option>
          </select>
        </div>
        {dayType === 'working' && (
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              placeholder="Start KM"
              value={startKm}
              onChange={(e) => setStartKm(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
            <input
              type="number"
              placeholder="End KM (optional)"
              value={endKm}
              onChange={(e) => setEndKm(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
          </div>
        )}
        <input
          placeholder="Remarks"
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        />
        <button
          type="submit"
          className="w-full min-h-[44px] rounded-[10px] bg-[#1F6F5B] text-white text-sm font-semibold"
        >
          {COPY.fuel.addEntry}
        </button>
      </form>

      {entries.slice(0, 5).map((e) => (
        <div key={e.id} className="text-xs border-t border-[#E3E6EA] pt-2 flex items-center justify-between">
          <div>
            <p className="font-semibold">
              {formatDisplayDate(e.entry_date)} · {e.day_type}
            </p>
            <p className="text-[#626A75]">
              KM: {e.start_km ?? '—'} → {e.end_km ?? '—'} ·{' '}
              {e.has_issue ? 'Issue flagged' : `₹${e.amount_inr ?? 0}`}
            </p>
          </div>
          {e.day_type === 'working' && e.end_km === null && (
            missingEndId === e.id ? (
              <div className="flex gap-1">
                <input
                  type="number"
                  placeholder="End"
                  value={missingEndVal}
                  onChange={(ev) => setMissingEndVal(ev.target.value)}
                  className="w-20 border border-[#E3E6EA] rounded px-2 py-1"
                />
                <button
                  type="button"
                  onClick={() => completeEndKm(e.id)}
                  className="px-2 py-1 bg-[#1F6F5B] text-white rounded"
                >
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setMissingEndId(e.id)}
                className="px-2 py-1 rounded border border-[#1F6F5B] text-[#1F6F5B]"
              >
                + End KM
              </button>
            )
          )}
        </div>
      ))}
    </section>
  );
}
