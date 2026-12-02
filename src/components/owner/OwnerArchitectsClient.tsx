'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDisplayDate } from '@/lib/dates';

interface OwnerArchitectRow {
  id: string;
  name: string;
  type: string;
  area: string | null;
  priority: 'A' | 'B' | 'C' | null;
  assigned_to: string | null;
  assigned_name: string;
  relationship_status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  health_status: string;
  next_visit_date: string | null;
  last_completed_visit_date: string | null;
}

export function OwnerArchitectsClient({
  architects,
  salesmen,
}: {
  architects: OwnerArchitectRow[];
  salesmen: Array<{ id: string; full_name: string }>;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('');
  const [priority, setPriority] = useState<'A' | 'B' | 'C'>('B');
  const [assignedTo, setAssignedTo] = useState('');
  const [dupWarn, setDupWarn] = useState(false);

  const createArchitect = async (e: React.FormEvent) => {
    e.preventDefault();
    setDupWarn(false);
    const res = await fetch('/api/architects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        phone: phone || null,
        area: area || null,
        priority,
        assigned_to: assignedTo || null,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      if (data.duplicate_warning) setDupWarn(true);
      setName('');
      setPhone('');
      setArea('');
      router.refresh();
    }
  };

  const updateSetup = async (
    archId: string,
    patch: { priority?: 'A' | 'B' | 'C' | null; assigned_to?: string | null; relationship_status?: string }
  ) => {
    await fetch(`/api/architects/${archId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'owner_setup', ...patch }),
    });
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <form onSubmit={createArchitect} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          required
          placeholder="Architect / Studio Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        />
        <input
          placeholder="10-digit Phone"
          maxLength={10}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        />
        <input
          placeholder="Area"
          value={area}
          onChange={(e) => setArea(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as 'A' | 'B' | 'C')}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
        >
          <option value="A">Priority A (15 days)</option>
          <option value="B">Priority B (30 days)</option>
          <option value="C">Priority C (60 days)</option>
        </select>
        <select
          value={assignedTo}
          onChange={(e) => setAssignedTo(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
        >
          <option value="">Assign salesman...</option>
          {salesmen.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="min-h-[44px] rounded-[10px] bg-[#1F6F5B] text-white text-sm font-semibold"
        >
          + Add Architect
        </button>
        {dupWarn && (
          <p className="sm:col-span-3 text-xs text-[#B76E00]">
            Warning: Same naam ya phone ka architect pehle se exist karta hai.
          </p>
        )}
      </form>

      <div className="space-y-2">
        {architects.map((a) => (
          <div key={a.id} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#171A1F]">
                {a.name} · <span className="text-xs font-semibold text-[#1F6F5B]">{a.health_status}</span>
              </p>
              <p className="text-xs text-[#626A75]">
                {a.type} · {a.area ?? '—'} · Assigned: {a.assigned_name} · Next: {formatDisplayDate(a.next_visit_date)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={a.priority ?? ''}
                onChange={(e) =>
                  updateSetup(a.id, {
                    priority: (e.target.value || null) as 'A' | 'B' | 'C' | null,
                  })
                }
                className="min-h-[40px] rounded-[8px] border border-[#E3E6EA] px-2 bg-white"
              >
                <option value="">Priority: None</option>
                <option value="A">A (15d)</option>
                <option value="B">B (30d)</option>
                <option value="C">C (60d)</option>
              </select>
              <select
                value={a.assigned_to ?? ''}
                onChange={(e) => updateSetup(a.id, { assigned_to: e.target.value || null })}
                className="min-h-[40px] rounded-[8px] border border-[#E3E6EA] px-2 bg-white"
              >
                <option value="">Unassigned</option>
                {salesmen.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
