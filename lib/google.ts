import 'server-only';
import { supabaseAdmin } from './supabase/admin';

export const GOOGLE_SCOPES = [
  'openid', 'email',
  'https://www.googleapis.com/auth/calendar',   // read availability, add shoot and dusk events
  'https://www.googleapis.com/auth/drive',      // create each job's folder inside the agency folders, read delivered files
  'https://www.googleapis.com/auth/gmail.send', // email agents from the studio account (e.g. a change they asked for is done)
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
  const j = await res.json();
  lastScope = String(j.scope || '');
  return j.access_token as string;
}
let lastScope = '';

/** True once the connected account has allowed the portal to send email (reconnect Google after adding Gmail). */
export async function canEmail(): Promise<boolean> {
  if (!(await googleAccessToken())) return false;
  return lastScope.includes('gmail.send');
}

const b64url = (s: string) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const mimeWord = (s: string) => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`;

/** Sends a plain email from the connected Carbon Common Google account. Returns why it didn't send, or ''. */
export async function sendMail(to: string, subject: string, text: string, replyTo = 'hello@carboncommon.com.au'): Promise<string> {
  const t = await googleAccessToken();
  if (!t) return 'Google is not connected.';
  if (!lastScope.includes('gmail.send')) return 'Reconnect Google in Team back end → Settings so the portal can send email.';
  const raw = [
    `To: ${to}`, `Reply-To: ${replyTo}`, `Subject: ${mimeWord(subject)}`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
    Buffer.from(text, 'utf8').toString('base64'),
  ].join('\r\n');
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(raw) }),
  });
  if (r.ok) return '';
  const body = (await r.text()).replace(/\s+/g, ' ').slice(0, 400);
  console.error('email failed', r.status, body);
  return /has not been used|disabled/i.test(body) ? 'Turn on the Gmail API in Google Cloud, then try again.' : 'The email did not send.';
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
