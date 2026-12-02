import { Suspense } from 'react';
import Link from 'next/link';
import { requireOwnerProfile } from '@/lib/auth/session';
import { COPY } from '@/lib/copy';
import { LogoutButton } from '@/components/shared/LogoutButton';

const OWNER_LINKS = [
  { href: '/owner', label: COPY.navOwner.overview },
  { href: '/owner/queue', label: COPY.navOwner.queue },
  { href: '/owner/team', label: COPY.navOwner.team },
  { href: '/owner/sites', label: COPY.navOwner.sites },
  { href: '/owner/architects', label: COPY.navOwner.architects },
  { href: '/owner/orders', label: COPY.navOwner.orders },
  { href: '/owner/fuel', label: COPY.navOwner.fuel },
  { href: '/owner/activity', label: COPY.navOwner.activity },
  { href: '/owner/settings', label: COPY.navOwner.settings },
];

async function OwnerShell({ children }: { children: React.ReactNode }) {
  const profile = await requireOwnerProfile();

  return (
    <div className="min-h-screen flex flex-col bg-[#f2f4f7]">
      <header className="bg-white border-b border-[#e3e6ea] sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/owner" className="inline-flex items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt={COPY.appName} className="h-9 w-auto object-contain" />
            </Link>
            <span className="hidden sm:inline-block text-xs px-2.5 py-0.5 rounded-full bg-[#e6f6e8] text-[#1e7e28] font-bold">
              Owner · {profile.full_name}
            </span>
          </div>
          <nav className="flex flex-wrap items-center gap-1.5">
            {OWNER_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="min-h-[38px] inline-flex items-center px-3.5 rounded-full text-sm font-bold text-[#495057] hover:text-[#111315] hover:bg-[#f2f4f7] transition-colors"
              >
                {item.label}
              </Link>
            ))}
            <LogoutButton />
          </nav>
        </div>
      </header>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5">{children}</main>
    </div>
  );
}

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f2f4f7] text-sm text-[#495057]">
          {COPY.common.loading}
        </div>
      }
    >
      <OwnerShell>{children}</OwnerShell>
    </Suspense>
  );
}
