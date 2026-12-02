import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { requireActiveProfile } from '@/lib/auth/session';
import { COPY } from '@/lib/copy';

async function RoleRedirect() {
  const profile = await requireActiveProfile();
  if (profile.role === 'owner') {
    redirect('/owner');
  }
  redirect('/aaj');
  return null;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-[#F1F3F5] text-sm text-[#626A75]">
          {COPY.common.loading}
        </main>
      }
    >
      <RoleRedirect />
    </Suspense>
  );
}
