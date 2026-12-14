import 'server-only';
import { supabaseAdmin } from './supabase/admin';

export const GOOGLE_SCOPES = [
  'openid', 'email',
  'https://www.googleapis.com/auth/calendar',   // read availability, add shoot and dusk events
  'https://www.googleapis.com/auth/drive',      // create each job's folder inside the agency folders, read delivered files
];

export const googleReady = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export type GoogleSettings = { calendarId?: string; driveFolderId?: string; driveFolderName?: string };

export async function getGoogle() {
  const { data } = await supabaseAdmin().from('integrations').select('*').eq('provider', 'google').maybeSingle();
  return data as null | { account_email: string | null; refresh_token: string | null; settings: GoogleSettings };
}

/** A fresh access token for the connected Carbon Common Google account. */
export async function googleAccessToken(): Promise<string | null> {
  const g = await getGoogle();
  if (!g?.refresh_token) return null;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: g.refresh_token, grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) return null;
  return (await res.json()).access_token as string;
}

export async function googleGet<T>(url: string): Promise<T | null> {
  const t = await googleAccessToken();
  if (!t) return null;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${t}` } });
  return r.ok ? ((await r.json()) as T) : null;
}

export function siteOrigin(h: Headers) {
  return `${h.get('x-forwarded-proto') || 'https'}://${h.get('host')}`;
}
