import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';

export interface UserProfile {
  id: string;
  full_name: string;
  phone: string | null;
  role: 'owner' | 'salesman';
  is_active: boolean;
  fuel_enabled: boolean;
}

export async function getCurrentProfile(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    const uid = cookieStore.get('local_dev_uid')?.value;
    if (!uid) return null;
    const found = getLocalStore().users.find((u) => u.id === uid);
    if (!found) return null;
    return {
      id: found.id,
      full_name: found.full_name,
      phone: found.phone,
      role: found.role,
      is_active: found.is_active,
      fuel_enabled: found.fuel_enabled,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, phone, role, is_active, fuel_enabled')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile) return null;
  return profile as UserProfile;
}

export async function requireActiveProfile(): Promise<UserProfile> {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }
  if (!profile.is_active) {
    redirect('/login?inactive=1');
  }
  return profile;
}

export async function requireOwnerProfile(): Promise<UserProfile> {
  const profile = await requireActiveProfile();
  if (profile.role !== 'owner') {
    redirect('/aaj');
  }
  return profile;
}
