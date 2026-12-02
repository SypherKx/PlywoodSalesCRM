'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { COPY } from '@/lib/copy';
import { formatDisplayDate } from '@/lib/dates';

interface OwnerSiteRow {
  id: string;
  site_code: string;
  name: string;
  location: string;
  status: string;
  assigned_to: string | null;
  assigned_name: string;
  planning_status: string;
  next_follow_up_date: string | null;
  lead_stage: string;
  progress_pct: number;
  remove_reason: string | null;
  removal_request_reason: string | null;
  missing_details: boolean;
}

export function OwnerSitesClient({
  sites,
  salesmen,
}: {
  sites: OwnerSiteRow[];
  salesmen: Array<{ id: string; full_name: string }>;
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'unassigned' | 'removed' | 'quality'>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState('');
  const [removeReason, setRemoveReason] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = sites.filter((s) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      s.site_code.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.location.toLowerCase().includes(q);
    if (!matchesQ) return false;
    if (tab === 'unassigned') return s.status === 'active' && !s.assigned_to;
    if (tab === 'removed') return s.status === 'removed';
    if (tab === 'quality') return s.missing_details || Boolean(s.removal_request_reason);
    return s.status !== 'removed';
  });

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const bulkAssign = async () => {
    if (selected.length === 0 || !bulkAssignee || busy) return;
    setBusy(true);
    try {
      await fetch('/api/owner/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_assign',
          site_ids: selected,
          assigned_to: bulkAssignee === 'unassign' ? null : bulkAssignee,
        }),
      });
      setSelected([]);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const removeSite = async (siteId: string) => {
    const reason = removeReason.trim() || window.prompt('Remove reason daalein:') || '';
    if (!reason) return;
    await fetch('/api/owner/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'remove', site_id: siteId, reason }),
    });
    setRemoveReason('');
    router.refresh();
  };

  const restoreSite = async (siteId: string) => {
    await fetch('/api/owner/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'restore', site_id: siteId }),
    });
    router.refresh();
  };

  const exportCsv = () => {
    const header = ['Site Code', 'Name', 'Location', 'Status', 'Salesman', 'Planning', 'Next Date', 'Lead Stage'];
    const rows = filtered.map((s) => [
      s.site_code,
      s.name,
      s.location,
      s.status,
      s.assigned_name,
      s.planning_status,
      s.next_follow_up_date ?? '',
      s.lead_stage,
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sites-export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          placeholder={COPY.common.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-h-[44px] w-full sm:w-64 rounded-[10px] border border-[#E3E6EA] bg-white px-3"
        />
        <button
          type="button"
          onClick={exportCsv}
          className="min-h-[44px] px-4 rounded-[10px] border border-[#E3E6EA] bg-white text-sm font-medium hover:bg-[#F1F3F5]"
        >
          {COPY.common.exportCsv}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {(
          [
            ['all', 'Active'],
            ['unassigned', 'To Assign'],
            ['removed', 'Removed'],
            ['quality', 'Data Quality'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 py-2 rounded-[10px] border font-medium ${
              tab === k ? 'bg-[#1F6F5B] text-white border-[#1F6F5B]' : 'bg-white border-[#E3E6EA]'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {selected.length > 0 && (
        <div className="bg-white border border-[#1F6F5B] rounded-[10px] p-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold">{selected.length} selected</span>
          <select
            value={bulkAssignee}
            onChange={(e) => setBulkAssignee(e.target.value)}
            className="min-h-[40px] rounded-[8px] border border-[#E3E6EA] px-2 bg-white text-sm"
          >
            <option value="">Salesman chunein...</option>
            <option value="unassign">Unassign</option>
            {salesmen.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={bulkAssign}
            className="min-h-[40px] px-3 rounded-[8px] bg-[#1F6F5B] text-white text-xs font-semibold"
          >
            Bulk Assign
          </button>
        </div>
      )}

      <div className="space-y-2">
        {filtered.map((s) => (
          <div
            key={s.id}
            className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={selected.includes(s.id)}
                onChange={() => toggleSelect(s.id)}
                className="mt-1 w-4 h-4 accent-[#1F6F5B]"
              />
              <div>
                <p className="text-sm font-bold text-[#171A1F]">
                  {s.site_code} · {s.name}
                </p>
                <p className="text-xs text-[#626A75]">
                  {s.location} · Salesman: {s.assigned_name} · Next: {formatDisplayDate(s.next_follow_up_date)} ({s.planning_status})
                </p>
                <p className="text-xs text-[#626A75]">
                  Stage: {s.lead_stage} ({s.progress_pct}%)
                  {s.removal_request_reason ? ` · Removal requested: ${s.removal_request_reason}` : ''}
                  {s.remove_reason ? ` · Removed: ${s.remove_reason}` : ''}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              {s.status === 'removed' ? (
                <button
                  type="button"
                  onClick={() => restoreSite(s.id)}
                  className="min-h-[40px] px-3 rounded-[8px] border border-[#1F6F5B] text-[#1F6F5B] text-xs font-semibold"
                >
                  Restore
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => removeSite(s.id)}
                  className="min-h-[40px] px-3 rounded-[8px] border border-[#C92A2A]/40 text-[#C92A2A] text-xs font-semibold"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
