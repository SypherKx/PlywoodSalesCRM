'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function ImportReconcileClient() {
  const router = useRouter();
  const [tabName, setTabName] = useState('sites');
  const [csvText, setCsvText] = useState(
    'site_code,name,location,carpenter_phone,construction_stage,remarks\nSITE-0001,Test Site,Gomti Nagar,98765432101,CAN SUPPLY PERFECT LEAD,Follow up 11 Dec'
  );
  const [result, setResult] = useState<string | null>(null);

  const runAction = async (action: 'dry_run' | 'apply' | 'reconcile_preview') => {
    const res = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        tab_name: tabName,
        filename: `${tabName}.csv`,
        csv_text: csvText,
      }),
    });
    const data = await res.json();
    setResult(JSON.stringify(data, null, 2));
    if (action === 'apply') router.refresh();
  };

  return (
    <div className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-3">
      <h2 className="text-base font-bold text-[#171A1F]">
        CSV Import (Dry Run, Anomaly Flagging &amp; 02 Dec 2026 Reconciliation)
      </h2>
      <div className="flex flex-wrap gap-2">
        <select
          value={tabName}
          onChange={(e) => setTabName(e.target.value)}
          className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white text-sm"
        >
          <option value="sites">Sites</option>
          <option value="architects">Architects</option>
          <option value="fuel_entries">Fuel Entries</option>
          <option value="fuel_payments">Fuel Payments</option>
        </select>
        <button
          type="button"
          onClick={() => runAction('dry_run')}
          className="min-h-[44px] px-4 rounded-[10px] border border-[#1F6F5B] text-[#1F6F5B] text-sm font-semibold"
        >
          Dry Run Preview
        </button>
        <button
          type="button"
          onClick={() => runAction('apply')}
          className="min-h-[44px] px-4 rounded-[10px] bg-[#1F6F5B] text-white text-sm font-semibold"
        >
          Approve &amp; Apply
        </button>
        <button
          type="button"
          onClick={() => runAction('reconcile_preview')}
          className="min-h-[44px] px-4 rounded-[10px] border border-[#E3E6EA] text-sm font-medium"
        >
          Run 02 Dec 2026 Reconciliation
        </button>
      </div>

      <textarea
        rows={5}
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        className="w-full rounded-[10px] border border-[#E3E6EA] p-3 font-mono text-xs"
      />

      {result && (
        <pre className="bg-[#F1F3F5] border border-[#E3E6EA] rounded-[10px] p-3 text-xs overflow-x-auto">
          {result}
        </pre>
      )}
    </div>
  );
}
