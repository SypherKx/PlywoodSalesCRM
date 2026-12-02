import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { encryptToken } from '@/lib/crypto';
import { isSupabaseConfigured } from '@/lib/local-dev/store';

export async function GET(request: NextRequest) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');
  const savedState = request.cookies.get('google_oauth_state')?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL('/me?calendar=state_error', request.url));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return NextResponse.redirect(new URL('/me?calendar=missing_config', request.url));
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const tokenJson = (await tokenRes.json()) as {
    refresh_token?: string;
    error?: string;
  };

  if (!tokenRes.ok || !tokenJson.refresh_token) {
    return NextResponse.redirect(new URL('/me?calendar=token_error', request.url));
  }

  if (isSupabaseConfigured()) {
    const encrypted = encryptToken(tokenJson.refresh_token);
    const admin = createAdminClient();
    await admin.from('calendar_connections').upsert(
      {
        user_id: actor.id,
        encrypted_refresh_token: encrypted.encrypted,
        iv: encrypted.iv,
        auth_tag: encrypted.authTag,
        status: 'connected',
        last_error: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  }

  const res = NextResponse.redirect(new URL('/me?calendar=connected', request.url));
  res.cookies.delete('google_oauth_state');
  return res;
}
