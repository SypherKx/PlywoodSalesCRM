'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { COPY } from '@/lib/copy';

export default function AddSitePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [nameSource, setNameSource] = useState<'client' | 'architect'>('client');
  const [isTemporary, setIsTemporary] = useState(false);
  const [location, setLocation] = useState('');
  const [landmark, setLandmark] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [architectName, setArchitectName] = useState('');
  const [architectPhone, setArchitectPhone] = useState('');
  const [carpenterName, setCarpenterName] = useState('');
  const [carpenterPhone, setCarpenterPhone] = useState('');
  const [firstFollowUp, setFirstFollowUp] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          name_source: nameSource,
          is_name_temporary: isTemporary,
          location,
          landmark: landmark || null,
          client_name: clientName || undefined,
          client_phone: clientPhone || undefined,
          architect_name: architectName || undefined,
          architect_phone: architectPhone || undefined,
          carpenter_name: carpenterName || undefined,
          carpenter_phone: carpenterPhone || undefined,
          first_follow_up_date: firstFollowUp || null,
          remarks: remarks || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? COPY.common.errorGeneric);
        return;
      }
      router.push(`/sites/${data.id}`);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-4">
      <h1 className="text-lg font-bold text-[#171A1F]">{COPY.sites.addSite}</h1>

      {error && (
        <div className="rounded-[10px] bg-[#C92A2A]/10 text-[#C92A2A] px-3 py-2 text-sm">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium mb-1">{COPY.sites.siteName} *</label>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          placeholder="e.g. Sharma Villa"
        />
      </div>

      <div className="flex items-center gap-3">
        <select
          value={nameSource}
          onChange={(e) => setNameSource(e.target.value as 'client' | 'architect')}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white flex-1"
        >
          <option value="client">Client Name</option>
          <option value="architect">Architect Name</option>
        </select>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={isTemporary}
            onChange={(e) => setIsTemporary(e.target.checked)}
            className="w-4 h-4 accent-[#1F6F5B]"
          />
          {COPY.sites.isTemporary}
        </label>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">{COPY.sites.location} *</label>
        <input
          required
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          placeholder="e.g. Gomti Nagar, Lucknow"
        />
      </div>

      <input
        value={landmark}
        onChange={(e) => setLandmark(e.target.value)}
        className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        placeholder={COPY.sites.landmark}
      />

      <div className="space-y-2 pt-2 border-t border-[#E3E6EA]">
        <p className="text-xs font-semibold text-[#626A75]">{COPY.sites.contacts} (optional)</p>
        <div className="grid grid-cols-2 gap-2">
          <input
            placeholder="Client name"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <input
            placeholder="Client 10-digit phone"
            maxLength={10}
            value={clientPhone}
            onChange={(e) => setClientPhone(e.target.value)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <input
            placeholder="Architect name"
            value={architectName}
            onChange={(e) => setArchitectName(e.target.value)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <input
            placeholder="Architect 10-digit phone"
            maxLength={10}
            value={architectPhone}
            onChange={(e) => setArchitectPhone(e.target.value)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <input
            placeholder="Carpenter name"
            value={carpenterName}
            onChange={(e) => setCarpenterName(e.target.value)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <input
            placeholder="Carpenter 10-digit phone"
            maxLength={10}
            value={carpenterPhone}
            onChange={(e) => setCarpenterPhone(e.target.value)}
            className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#626A75] mb-1">
          {COPY.sites.firstFollowUp} (optional)
        </label>
        <input
          type="date"
          value={firstFollowUp}
          onChange={(e) => setFirstFollowUp(e.target.value)}
          className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
        />
      </div>

      <textarea
        rows={2}
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
        className="w-full rounded-[10px] border border-[#E3E6EA] p-3"
        placeholder={COPY.sites.remarks}
      />

      <button
        type="submit"
        disabled={submitting}
        className="w-full min-h-[44px] rounded-[10px] bg-[#1F6F5B] text-white font-semibold hover:bg-[#195a49] disabled:opacity-60"
      >
        {submitting ? COPY.common.saving : COPY.common.save}
      </button>
    </form>
  );
}
