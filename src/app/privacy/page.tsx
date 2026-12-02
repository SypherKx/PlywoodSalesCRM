import { COPY } from '@/lib/copy';

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#F1F3F5] py-10 px-4">
      <div className="max-w-2xl mx-auto bg-white border border-[#E3E6EA] rounded-[10px] p-6 space-y-4">
        <h1 className="text-xl font-bold text-[#171A1F]">
          Privacy Policy — {COPY.appName}
        </h1>
        <p className="text-sm text-[#626A75]">Effective Date: 02 Dec 2026</p>
        <p className="text-sm text-[#171A1F] leading-relaxed">
          {COPY.appName} is an internal field sales CRM used by our sales team and management.
          When a team member connects their Google Calendar, we request only the{' '}
          <code>https://www.googleapis.com/auth/calendar.events.owned</code> scope to create,
          update, and remove follow-up reminders on their own calendar.
        </p>
        <ul className="list-disc pl-5 text-sm text-[#171A1F] space-y-1">
          <li>We do not read, share, or sell personal calendar events or contacts.</li>
          <li>OAuth refresh tokens are encrypted at rest using AES-256-GCM and never exposed to client browsers.</li>
          <li>Team members can disconnect Google Calendar at any time from the &quot;Me&quot; screen.</li>
        </ul>
      </div>
    </main>
  );
}
