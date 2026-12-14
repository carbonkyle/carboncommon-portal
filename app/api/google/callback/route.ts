import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { siteOrigin } from '@/lib/google';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function GET(request: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/team/settings?google=${q}`, request.url));
  const me = await getMe();
  if (me?.role !== 'team') return NextResponse.redirect(new URL('/', request.url));
  const sp = request.nextUrl.searchParams;
  if (!sp.get('code') || sp.get('state') !== request.cookies.get('g_state')?.value) return back('failed');

  const tok = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: sp.get('code')!, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${siteOrigin(request.headers)}/api/google/callback`, grant_type: 'authorization_code',
    }),
  });
  if (!tok.ok) return back('failed');
  const t = await tok.json();
  if (!t.refresh_token) return back('norefresh');
  const who = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${t.access_token}` } });
  const email = who.ok ? (await who.json()).email : null;

  const admin = supabaseAdmin();
  const { data: old } = await admin.from('integrations').select('settings').eq('provider', 'google').maybeSingle();
  await admin.from('integrations').upsert({
    provider: 'google', account_email: email, refresh_token: t.refresh_token,
    settings: old?.settings || {}, updated_at: new Date().toISOString(),
  });
  const res = back('connected');
  res.cookies.delete({ name: 'g_state', path: '/api/google' });
  return res;
}
