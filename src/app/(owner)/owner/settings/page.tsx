import Link from 'next/link';
import { requireOwnerProfile } from '@/lib/auth/session';
import { ImportReconcileClient } from '@/components/owner/ImportReconcileClient';

export default async function OwnerSettingsPage() {
  await requireOwnerProfile();

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-[#171A1F]">Settings, Import &amp; Documentation</h1>

      <section className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-2 text-sm">
        <h2 className="font-bold text-[#171A1F]">Configured Business Rules</h2>
        <ul className="list-disc pl-5 text-xs text-[#626A75] space-y-1">
          <li>Default Site Follow-up Interval: 7 days</li>
          <li>Architect Repeat Days: A = 15, B = 30, C = 60 (Owner-only priority)</li>
          <li>Weekly Off: Sunday (auto dates skip Sunday; Sunday manual/fuel entries allowed)</li>
          <li>Fuel Rate: ₹4/km before 01 Jul 2026, ₹5/km from 01 Jul 2026 (Payable ledger starts 01 Jun 2026)</li>
          <li>Google Calendar Scope: <code>https://www.googleapis.com/auth/calendar.events.owned</code></li>
        </ul>
      </section>

      <ImportReconcileClient />

      <section className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-2 text-xs text-[#626A75]">
        <h2 className="text-sm font-bold text-[#171A1F]">Google Calendar &amp; Backup Guide</h2>
        <p>
          1. Google Cloud Console me OAuth 2.0 Client ID (Web App) banayein aur redirect URI{' '}
          <code>/api/auth/google/callback</code> add karein.
        </p>
        <p>
          2. Consent screen ko Production par publish karein aur{' '}
          <Link href="/privacy" className="text-[#1F6F5B] underline">
            /privacy
          </Link>{' '}
          URL verify karein.
        </p>
        <p>
          3. Backup: Supabase Dashboard se daily automated Postgres backups ON rakhein aur Owner Sites / Activity screens se CSV export karein.
        </p>
      </section>
    </div>
  );
}
