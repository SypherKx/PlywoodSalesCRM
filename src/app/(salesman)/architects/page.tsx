'use client';

import { useEffect, useState } from 'react';
import { COPY } from '@/lib/copy';
import { formatDisplayDate, getIstToday } from '@/lib/dates';

interface ArchitectItem {
  id: string;
  name: string;
  type: string;
  phone: string | null;
  area: string | null;
  priority: string | null;
  health_status: string;
  next_visit_date: string | null;
  last_completed_visit_date: string | null;
  promised_actions?: Array<{ id: string; title: string; due_date: string; status: string }>;
}

export default function SalesmanArchitectsPage() {
  const [architects, setArchitects] = useState<ArchitectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeArchId, setActiveArchId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<'relationship_visit' | 'new_site_referral' | 'no_meeting'>('relationship_visit');
  const [discussion, setDiscussion] = useState('');
  const [actionTitle, setActionTitle] = useState('');
  const [actionDate, setActionDate] = useState(getIstToday());
  const [referredSiteName, setReferredSiteName] = useState('');
  const [referredLocation, setReferredLocation] = useState('');
  const [banner, setBanner] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch('/api/architects');
    const data = await res.json();
    setArchitects(data.architects ?? []);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    fetch('/api/architects')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setArchitects(data.architects ?? []);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logMeeting = async (archId: string) => {
    setBanner(null);
    const res = await fetch(`/api/architects/${archId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'meeting',
        meeting_date: getIstToday(),
        outcome,
        discussion,
      }),
    });
    if (res.ok) {
      if (outcome === 'new_site_referral' && referredSiteName && referredLocation) {
        await fetch('/api/sites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: referredSiteName,
            name_source: 'architect',
            location: referredLocation,
            remarks: `Referred during architect meeting`,
          }),
        });
      }
      setDiscussion('');
      setReferredSiteName('');
      setReferredLocation('');
      setActiveArchId(null);
      setBanner('Meeting log ho gayi!');
      await load();
    }
  };

  const addPromisedAction = async (archId: string) => {
    if (!actionTitle.trim()) return;
    await fetch(`/api/architects/${archId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'promised_action',
        title: actionTitle,
        due_date: actionDate,
      }),
    });
    setActionTitle('');
    setBanner('Promised action add ho gaya!');
    await load();
  };

  const completeAction = async (archId: string, fuId: string) => {
    await fetch(`/api/architects/${archId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'complete_promised_action',
        follow_up_id: fuId,
      }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-[#171A1F]">{COPY.architects.title}</h1>
      {banner && (
        <div className="rounded-[10px] bg-[#1F6F5B]/10 text-[#1F6F5B] px-3 py-2 text-sm">
          {banner}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 text-sm text-[#626A75]">
          {COPY.common.loading}
        </div>
      ) : architects.length === 0 ? (
        <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 text-sm text-[#626A75]">
          {COPY.common.noData}
        </div>
      ) : (
        architects.map((a) => (
          <div key={a.id} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-bold text-[#171A1F]">{a.name}</h2>
                <p className="text-xs text-[#626A75]">
                  {a.type} · {a.area ?? '—'} · Priority: {a.priority ?? 'Needs setup'}
                </p>
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#F1F3F5] text-[#171A1F]">
                {a.health_status}
              </span>
            </div>

            <div className="text-xs text-[#626A75] flex flex-wrap gap-3">
              <span>Next: {formatDisplayDate(a.next_visit_date)}</span>
              <span>Last: {formatDisplayDate(a.last_completed_visit_date)}</span>
              {a.phone && (
                <a href={`tel:${a.phone}`} className="text-[#1F6F5B] font-semibold">
                  Call {a.phone}
                </a>
              )}
            </div>

            {(a.promised_actions ?? []).filter((p) => p.status === 'open').length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#E3E6EA]">
                <p className="text-xs font-semibold text-[#626A75]">{COPY.architects.promisedActions}</p>
                {(a.promised_actions ?? [])
                  .filter((p) => p.status === 'open')
                  .map((pa) => (
                    <div key={pa.id} className="flex items-center justify-between text-xs bg-[#F1F3F5] p-2 rounded">
                      <span>
                        {pa.title} ({formatDisplayDate(pa.due_date)})
                      </span>
                      <button
                        type="button"
                        onClick={() => completeAction(a.id, pa.id)}
                        className="px-2 py-1 rounded bg-[#1F6F5B] text-white font-medium"
                      >
                        Done
                      </button>
                    </div>
                  ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveArchId(activeArchId === a.id ? null : a.id)}
              className="w-full min-h-[44px] rounded-[10px] border border-[#1F6F5B] text-[#1F6F5B] text-sm font-semibold"
            >
              {activeArchId === a.id ? COPY.common.cancel : COPY.architects.logMeeting}
            </button>

            {activeArchId === a.id && (
              <div className="space-y-3 pt-2 border-t border-[#E3E6EA]">
                <select
                  value={outcome}
                  onChange={(e) =>
                    setOutcome(
                      e.target.value as 'relationship_visit' | 'new_site_referral' | 'no_meeting'
                    )
                  }
                  className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
                >
                  <option value="relationship_visit">Relationship Visit</option>
                  <option value="new_site_referral">New Site Referral</option>
                  <option value="no_meeting">No Meeting (Not counted as completed)</option>
                </select>

                {outcome === 'new_site_referral' && (
                  <div className="space-y-2 bg-[#F1F3F5] p-3 rounded-[10px]">
                    <p className="text-xs font-semibold text-[#171A1F]">{COPY.architects.referSite}</p>
                    <input
                      placeholder="Referred site naam"
                      value={referredSiteName}
                      onChange={(e) => setReferredSiteName(e.target.value)}
                      className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
                    />
                    <input
                      placeholder="Location"
                      value={referredLocation}
                      onChange={(e) => setReferredLocation(e.target.value)}
                      className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
                    />
                  </div>
                )}

                <textarea
                  rows={2}
                  placeholder="Meeting discussion"
                  value={discussion}
                  onChange={(e) => setDiscussion(e.target.value)}
                  className="w-full rounded-[10px] border border-[#E3E6EA] p-3"
                />

                <button
                  type="button"
                  onClick={() => logMeeting(a.id)}
                  className="w-full min-h-[44px] rounded-[10px] bg-[#1F6F5B] text-white font-semibold"
                >
                  Meeting Save Karein
                </button>

                <div className="pt-2 border-t border-[#E3E6EA] space-y-2">
                  <p className="text-xs font-semibold text-[#626A75]">{COPY.architects.addAction}</p>
                  <input
                    placeholder="Promised action (e.g. Sample bhejna hai)"
                    value={actionTitle}
                    onChange={(e) => setActionTitle(e.target.value)}
                    className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
                  />
                  <input
                    type="date"
                    value={actionDate}
                    onChange={(e) => setActionDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
                  />
                  <button
                    type="button"
                    onClick={() => addPromisedAction(a.id)}
                    className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] font-medium"
                  >
                    + Action Jodein
                  </button>
                </div>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
