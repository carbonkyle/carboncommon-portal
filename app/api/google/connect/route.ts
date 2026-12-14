import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { GOOGLE_SCOPES, googleReady, siteOrigin } from '@/lib/google';

// Team only: sends you to Google to connect the Carbon Common calendar and Drive.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (me?.role !== 'team') return NextResponse.redirect(new URL('/', request.url));
  if (!googleReady()) return NextResponse.redirect(new URL('/team/settings?google=missing', request.url));
  const state = crypto.randomUUID();
  const origin = siteOrigin(request.headers);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: `${origin}/api/google/callback`, response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set('g_state', state, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/google', maxAge: 600 });
  return res;
}
