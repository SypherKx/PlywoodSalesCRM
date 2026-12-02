'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { COPY } from '@/lib/copy';

export function LogoutButton({ className = '' }: { className?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    if (loading) return;
    setLoading(true);
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      await fetch('/api/local-auth', { method: 'DELETE' });
    } else {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push('/login');
    router.refresh();
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 btn-outline-neutral-pill hover:bg-[#f2f4f7] disabled:opacity-60 ${className}`}
    >
      <LogOut className="w-4 h-4" />
      <span>{COPY.common.logout}</span>
    </button>
  );
}
