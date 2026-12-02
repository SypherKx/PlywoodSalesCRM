import { requireOwnerProfile, type UserProfile } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { COPY } from '@/lib/copy';
import { TeamManager } from '@/components/owner/TeamManager';

export default async function OwnerTeamPage() {
  const actor = await requireOwnerProfile();
  let users: UserProfile[] = [];

  if (!isSupabaseConfigured()) {
    users = getLocalStore().users.map((u) => ({
      id: u.id,
      full_name: u.full_name,
      phone: u.phone,
      role: u.role,
      is_active: u.is_active,
      fuel_enabled: u.fuel_enabled,
    }));
  } else {
    const supabase = await createClient();
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, phone, role, is_active, fuel_enabled')
      .order('created_at', { ascending: false });
    users = (data ?? []) as UserProfile[];
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#171A1F]">{COPY.team.title}</h1>
        <p className="text-sm text-[#626A75]">{COPY.team.subtitle}</p>
      </div>
      <TeamManager initialUsers={users} currentUserId={actor.id} />
    </div>
  );
}
