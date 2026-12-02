import { Suspense } from 'react';
import Link from 'next/link';
import { Building2, CalendarDays, Compass, PlusCircle, User } from 'lucide-react';
import { requireActiveProfile } from '@/lib/auth/session';
import { COPY } from '@/lib/copy';
import { LogoutButton } from '@/components/shared/LogoutButton';

const SALESMAN_LINKS = [
  { href: '/aaj', label: COPY.navSalesman.aaj },
  { href: '/sites', label: COPY.navSalesman.sites },
  { href: '/architects', label: COPY.navSalesman.architects },
  { href: '/me', label: COPY.navSalesman.me },
];

async function SalesmanShell({ children }: { children: React.ReactNode }) {
  const profile = await requireActiveProfile();

  return (
    <div className="min-h-screen flex flex-col bg-[#f2f4f7] pb-20 md:pb-0">
      <header className="bg-white border-b border-[#e3e6ea] sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/aaj" className="inline-flex items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt={COPY.appName} className="h-9 w-auto object-contain" />
            </Link>
            <span className="hidden sm:inline-block text-xs px-2.5 py-0.5 rounded-full bg-[#e6f6e8] text-[#1e7e28] font-bold capitalize">
              {profile.full_name}
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-2">
            {SALESMAN_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="min-h-[38px] inline-flex items-center px-3.5 rounded-full text-sm font-bold text-[#495057] hover:text-[#111315] hover:bg-[#f2f4f7]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/sites/new"
              className="min-h-[38px] inline-flex items-center px-4 rounded-full border border-[#30a83c] text-[#30a83c] text-sm font-bold hover:bg-[#e6f6e8]"
            >
              + {COPY.navSalesman.add}
            </Link>
            <LogoutButton />
          </nav>

          <span className="md:hidden text-xs px-2.5 py-1 rounded-full bg-[#e6f6e8] text-[#1e7e28] font-bold capitalize">
            {profile.role}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5">{children}</main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#e3e6ea] z-30">
        <div className="grid grid-cols-5">
          <Link
            href="/aaj"
            className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[#111315] hover:bg-[#f2f4f7]"
          >
            <CalendarDays className="w-5 h-5 text-[#30a83c]" />
            <span>{COPY.navSalesman.aaj}</span>
          </Link>
          <Link
            href="/sites"
            className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[#111315] hover:bg-[#f2f4f7]"
          >
            <Building2 className="w-5 h-5 text-[#30a83c]" />
            <span>{COPY.navSalesman.sites}</span>
          </Link>
          <Link
            href="/sites/new"
            className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[#30a83c] hover:bg-[#f2f4f7]"
          >
            <PlusCircle className="w-6 h-6 text-[#30a83c]" />
            <span>Add</span>
          </Link>
          <Link
            href="/architects"
            className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[#111315] hover:bg-[#f2f4f7]"
          >
            <Compass className="w-5 h-5 text-[#30a83c]" />
            <span>{COPY.navSalesman.architects}</span>
          </Link>
          <Link
            href="/me"
            className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[#111315] hover:bg-[#f2f4f7]"
          >
            <User className="w-5 h-5 text-[#30a83c]" />
            <span>{COPY.navSalesman.me}</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}

export default function SalesmanLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f2f4f7] text-sm text-[#495057]">
          {COPY.common.loading}
        </div>
      }
    >
      <SalesmanShell>{children}</SalesmanShell>
    </Suspense>
  );
}
