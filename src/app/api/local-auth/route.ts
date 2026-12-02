import { NextResponse } from 'next/server';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';
import { loginSchema } from '@/lib/validation/auth';

export const LOCAL_COOKIE_NAME = 'local_dev_uid';

export async function POST(request: Request) {
  if (isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Local auth disabled when Supabase is configured' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Email ya password galat hai.' }, { status: 400 });
  }

  const store = getLocalStore();
  const user = store.users.find(
    (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase() && u.password === parsed.data.password
  );

  if (!user) {
    return NextResponse.json({ error: 'Email ya password galat hai.' }, { status: 401 });
  }

  if (!user.is_active) {
    return NextResponse.json({ error: 'Aapka account band (inactive) hai.' }, { status: 403 });
  }

  const res = NextResponse.json({ ok: true, role: user.role });
  res.cookies.set(LOCAL_COOKIE_NAME, user.id, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(LOCAL_COOKIE_NAME);
  return res;
}
