import 'server-only';
import { getGoogle, googleAccessToken } from './google';
import { clientPrices, type ItemId } from './prices';

/* ---------- Booking rules (Kyle, 14 Dec 2026) ----------
   Mon–Fri, shoots between 9am and 5pm Sydney time, at most 3 shoots a day, travel time between shoots.
   Lengths: Essentials 1h, Sales Marketing 1.5h, Premium 4h, Rental 45m; iGUIDE adds 45m (included in Premium's 4h).
   Dusk: a separate 45-minute visit starting 20 minutes before sunset. It doesn't count towards the 3, and only one a day. */
export const TZ = 'Australia/Sydney';
export const TIMES = ['9:00am', '9:30am', '10:00am', '10:30am', '11:00am', '11:30am', '12:00pm', '12:30pm', '1:00pm', '1:30pm', '2:00pm', '2:30pm', '3:00pm', '3:30pm'];
const DAY_END = 17 * 60, MAX_SHOOTS = 3, BUFFER = 10, NO_ADDRESS_TRAVEL = 30, DUSK_LEN = 45;
export const HOLS = ['2026-12-25', '2026-12-28', '2027-01-01', '2027-01-26', '2027-03-26', '2027-03-29', '2027-04-26', '2027-06-14', '2027-10-04', '2027-12-27', '2027-12-28'];
const BASE: Record<string, number> = { pm: 60, sm: 90, premium: 240, rental: 45, video: 60 };   // Video only: 1h

export type Spec = {
  media: 'pm' | 'sm' | 'premium' | 'rental' | 'video'; social: 'suite' | 'none'; sx: string[]; post: 'auto' | 'drive';
  ads: boolean; tier: number; addons: string[]; rooms: number;
};
export const PKG_NAME: Record<string, string> = { pm: 'Essentials', sm: 'Sales Marketing', premium: 'Premium', rental: 'Rental', video: 'Video only' };
export const TIER = [{ id: 'launch', name: 'Launch', days: 14, len: '2 weeks' }, { id: 'growth', name: 'Growth', days: 14, len: '2 weeks' }, { id: 'max', name: 'Max', days: 28, len: '4 weeks' }] as const;

export const needsDusk = (s: Spec) => s.media === 'premium' || s.addons.includes('dusk');
export function shootMinutes(s: Spec) {
  return (BASE[s.media] ?? 60) + (s.addons.includes('iguide') && s.media !== 'premium' ? 45 : 0);
}

/* ---------- Time helpers (everything in Sydney time) ---------- */
const mins = (t: string) => { const m = /(\d+):(\d+)(am|pm)/.exec(t)!; return ((+m[1] % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + +m[2]; };
export const hm = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
function offsetFor(iso: string) {  // "+11:00" or "+10:00" for that Sydney date
  const p = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, timeZoneName: 'shortOffset' }).formatToParts(new Date(iso + 'T12:00:00Z'));
  const v = (p.find((x) => x.type === 'timeZoneName')?.value || 'GMT+10').replace('GMT', '');
  const [h, m = '00'] = v.split(':'); return `${h[0] === '-' ? '-' : '+'}${h.replace(/[+-]/, '').padStart(2, '0')}:${m.padStart(2, '0')}`;
}
export const at = (iso: string, minute: number) => `${iso}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00${offsetFor(iso)}`;
export const sydDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ });
const sydMinute = (d: Date) => { const [h, m] = d.toLocaleTimeString('en-GB', { timeZone: TZ, hour12: false }).split(':'); return (+h % 24) * 60 + +m; };
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isWorkday = (iso: string) => { const w = new Date(iso + 'T12:00:00Z').getUTCDay(); return w > 0 && w < 6 && !HOLS.includes(iso); };
export function businessDays(iso: string, n: number) { let d = iso, k = n; while (k > 0) { d = addDays(d, 1); if (isWorkday(d)) k--; } return d; }

/** Sunset in Sydney time (minutes after midnight), NOAA approximation. Good to a minute or two. */
export function sunsetMinute(iso: string, lat = -33.87, lng = 151.21) {
  const d = new Date(iso + 'T00:00:00Z'), J = d.getTime() / 864e5 + 2440587.5, n = Math.round(J - 2451545 + 0.0008);
  const Js = n - lng / 360, M = (357.5291 + 0.98560028 * Js) % 360, r = Math.PI / 180;
  const C = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
  const L = (M + C + 180 + 102.9372) % 360, Jt = 2451545 + Js + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * L * r);
  const dec = Math.asin(Math.sin(L * r) * Math.sin(23.44 * r));
  const w = Math.acos((Math.sin(-0.833 * r) - Math.sin(lat * r) * Math.sin(dec)) / (Math.cos(lat * r) * Math.cos(dec)));
  const set = new Date((Jt + w / (2 * Math.PI) - 2440587.5) * 864e5);
  return sydMinute(set);
}

/* ---------- Google Calendar ---------- */
type GEvent = {
  id: string; summary?: string; location?: string; transparency?: string; status?: string;
  start: { dateTime?: string; date?: string }; end: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
};
async function gfetch(url: string, init: RequestInit = {}) {
  const t = await googleAccessToken();
  if (!t) throw new Error('Google is not connected');
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...(init.headers || {}) }, cache: 'no-store' });
  if (!r.ok) throw new Error(`Google ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? null : r.json();
}
export async function calendarId() {
  const g = await getGoogle();
  return g?.settings?.calendarId || 'primary';
}
async function listEvents(fromIso: string, toIso: string): Promise<GEvent[]> {
  const cal = encodeURIComponent(await calendarId()), out: GEvent[] = [];
  let page = '';
  do {
    const q = new URLSearchParams({ timeMin: at(fromIso, 0), timeMax: at(addDays(toIso, 1), 0), singleEvents: 'true', orderBy: 'startTime', maxResults: '2500', ...(page ? { pageToken: page } : {}) });
    const r = await gfetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events?${q}`);
    out.push(...(r.items || [])); page = r.nextPageToken || '';
  } while (page);
  return out.filter((e) => e.status !== 'cancelled');
}
export async function eventsForJob(jobId: string): Promise<GEvent[]> {
  const cal = encodeURIComponent(await calendarId());
  const r = await gfetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events?privateExtendedProperty=${encodeURIComponent('cc_job=' + jobId)}&maxResults=50`);
  return (r.items || []).filter((e: GEvent) => e.status !== 'cancelled');
}
// sendUpdates=all: Google emails guests (hello@ and the agent) the invite, any change, and the cancellation
export async function insertEvent(body: Record<string, unknown>) {
  const cal = encodeURIComponent(await calendarId());
  return gfetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events?sendUpdates=all`, { method: 'POST', body: JSON.stringify(body) });
}
export async function patchEvent(id: string, body: Record<string, unknown>) {
  const cal = encodeURIComponent(await calendarId());
  return gfetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${id}?sendUpdates=all`, { method: 'PATCH', body: JSON.stringify(body) });
}
export async function deleteEvent(id: string) {
  const cal = encodeURIComponent(await calendarId());
  return gfetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${id}?sendUpdates=all`, { method: 'DELETE' });
}

/** Who gets each booking's calendar invite: the studio inbox, and the agent the booking is for. */
export const STUDIO_INBOX = 'hello@carboncommon.com.au';
export function guestsFor(agentEmail: string) {
  const list = [STUDIO_INBOX], e = (agentEmail || '').trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e !== STUDIO_INBOX) list.push(e);
  return {
    attendees: list.map((email) => ({ email })),
    guestsCanModify: false, guestsCanInviteOthers: false, guestsCanSeeOtherGuests: false,
  };
}
/** Adds the event, and if Google rejects a guest's address, adds it without guests so the booking still stands. */
export async function insertEventWithGuests(body: Record<string, unknown>, agentEmail: string) {
  try { return await insertEvent({ ...body, ...guestsFor(agentEmail) }); }
  catch (e) { console.error('invite failed, adding the event without guests', e); return insertEvent(body); }
}

/* ---------- Travel time (Google Routes) ---------- */
async function travelMinutes(from: string, to: string[]): Promise<Record<string, number>> {
  const key = process.env.GOOGLE_MAPS_KEY, out: Record<string, number> = {};
  if (!key || !from || !to.length) return out;
  const r = await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,condition' },
    body: JSON.stringify({ origins: [{ waypoint: { address: from } }], destinations: to.map((a) => ({ waypoint: { address: a } })), travelMode: 'DRIVE', regionCode: 'au' }),
  }).catch((e) => { console.error('travel: routes call failed', e); return null; });
  if (!r?.ok) { console.error('travel: routes error', r?.status, (await r?.text().catch(() => ''))?.replace(/\s+/g, ' ').slice(0, 2000)); return out; }
  const rows = (await r.json()) as { destinationIndex: number; duration?: string; condition?: string }[];
  for (const x of rows) if (x.condition === 'ROUTE_EXISTS' && x.duration) out[to[x.destinationIndex]] = Math.ceil(parseInt(x.duration) / 60);
  return out;
}

/* ---------- Availability ---------- */
type Busy = { s: number; e: number; loc: string; dusk: boolean };
const isDusk = (e: GEvent) => e.extendedProperties?.private?.cc_kind === 'dusk' || /\bdusk\b/i.test(e.summary || '');

export type Avail = { days: Record<string, string[]>; reason: Record<string, string> };
export async function availability(spec: Spec, address: string, fromIso: string, toIso: string, ignoreJob?: string): Promise<Avail> {
  const evs = (await listEvents(fromIso, toIso)).filter((e) => e.extendedProperties?.private?.cc_job !== ignoreJob || !ignoreJob);
  const byDay: Record<string, { allDay: boolean; busy: Busy[] }> = {};
  for (const e of evs) {
    if (e.start.date) {   // all-day: only blocks the day if marked busy
      if (e.transparency === 'transparent') continue;
      for (let d = e.start.date; d < (e.end.date || d); d = addDays(d, 1)) (byDay[d] ||= { allDay: false, busy: [] }).allDay = true;
      continue;
    }
    if (e.transparency === 'transparent' || !e.start.dateTime || !e.end.dateTime) continue;
    const s = new Date(e.start.dateTime), en = new Date(e.end.dateTime), d = sydDate(s);
    (byDay[d] ||= { allDay: false, busy: [] }).busy.push({ s: sydMinute(s), e: sydDate(en) === d ? sydMinute(en) : 24 * 60, loc: (e.location || '').trim(), dusk: isDusk(e) });
  }
  const locs = [...new Set(Object.values(byDay).flatMap((d) => d.busy.map((b) => b.loc)).filter(Boolean))].slice(0, 600);
  const travel = address ? await travelMinutes(address, locs) : {};
  const gap = (b: Busy) => (b.loc ? (travel[b.loc] ?? NO_ADDRESS_TRAVEL) : 0) + BUFFER;
  const fits = (s: number, e: number, busy: Busy[]) => busy.every((b) => e + gap(b) <= b.s || b.e + gap(b) <= s);

  const len = shootMinutes(spec), dusk = needsDusk(spec), out: Avail = { days: {}, reason: {} };
  for (let d = fromIso; d <= toIso; d = addDays(d, 1)) {
    if (!isWorkday(d)) continue;
    const day = byDay[d] || { allDay: false, busy: [] };
    if (day.allDay) { out.reason[d] = 'Not available'; out.days[d] = []; continue; }
    if (day.busy.filter((b) => !b.dusk).length >= MAX_SHOOTS) { out.reason[d] = 'Fully booked'; out.days[d] = []; continue; }
    let duskS = 0;
    if (dusk) {
      if (day.busy.some((b) => b.dusk)) { out.reason[d] = 'Dusk already booked'; out.days[d] = []; continue; }
      duskS = sunsetMinute(d) - 20;
      if (!fits(duskS, duskS + DUSK_LEN, day.busy)) { out.reason[d] = 'Dusk time taken'; out.days[d] = []; continue; }
    }
    out.days[d] = TIMES.filter((t) => {
      const s = mins(t), e = s + len;
      if (e > DAY_END) return false;
      if (dusk && e + BUFFER > duskS) return false;
      return fits(s, e, day.busy);
    });
  }
  return out;
}
export const minuteOf = mins;

/* ---------- What a booking costs and what gets made ---------- */
export function priceTotal(spec: Spec, zone: number, rates: Record<string, number>) {
  const P = clientPrices(zone, rates as Partial<Record<ItemId, number>>), prem = spec.media === 'premium';
  let t = P[spec.media as ItemId];
  if (spec.social === 'suite' && !prem) t += P.suite;
  if (spec.social === 'suite' && spec.sx.includes('agentpics')) t += P.agentpics;
  if (spec.ads) t += P[TIER[spec.tier]?.id as ItemId] ?? 0;
  for (const a of spec.addons) {
    if (prem && (a === 'dusk' || a === 'iguide')) continue;
    if (a === 'staging') t += P.staging * Math.max(1, spec.rooms || 1);
    else if (a in P) t += P[a as ItemId];
  }
  return t;
}

export type Card = { name: string; type: string; due: string | null; folder?: string };
/** One card per thing the team makes, with its due date from the turnaround rules. */
export function cards(spec: Spec, shootIso: string, auctionIso: string | null): Card[] {
  const out: Card[] = [], bd = (n: number) => businessDays(shootIso, n), dusk = needsDusk(spec);
  if (spec.media !== 'video') out.push(spec.media === 'rental' ? { name: 'Photos', type: 'Photos', due: bd(1), folder: '1 Photos' } : { name: 'Photos & drone', type: 'Photos & drone', due: bd(1), folder: '1 Photos & drone' });
  if (spec.media !== 'rental' && spec.media !== 'video') out.push({ name: 'Floor plan', type: 'Floor plan', due: bd(1), folder: '2 Floor plan' });
  if (spec.media === 'sm' || spec.media === 'premium' || spec.media === 'video') out.push({ name: 'Video', type: 'Video', due: bd(spec.media === 'premium' ? 3 : 2), folder: '3 Video' });
  // Dusk has no card: it's shot on the day and edited into the photos and video
  if (spec.media === 'premium' || spec.addons.includes('iguide')) out.push({ name: 'iGUIDE', type: 'iGUIDE', due: bd(1) });
  if (spec.social === 'suite' || spec.media === 'premium') out.push({ name: 'Social suite', type: 'Social suite', due: bd(2), folder: '4 Social suite' });
  if (spec.sx.includes('agentpics')) out.push({ name: 'Agent photos', type: 'Agent photos', due: bd(1), folder: '4 Social suite' });
  if (spec.addons.includes('staging')) out.push({ name: `Virtual staging (${Math.max(1, spec.rooms || 1)} rooms)`, type: 'Virtual staging', due: bd(2), folder: '1 Photos & drone' });
  if (spec.addons.includes('auction')) out.push({ name: 'Auction video', type: 'Auction video', due: auctionIso ? businessDays(auctionIso, 1) : null, folder: '3 Video' });
  if (spec.ads) { const T = TIER[spec.tier] || TIER[0]; out.push({ name: `${T.name} ads (${T.len})`, type: 'Ads', due: bd(2) }); }   // built and run in Meta, nothing in Drive
  return out;
}

/** "Sat 17 Jan", "17/1", "2027-01-17" → ISO date on or after today. */
export function parseLooseDate(s: string): string | null {
  s = (s || '').trim(); if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  let d: number | null = null, m: number | null = null;
  const a = /(\d{1,2})\s*([a-z]{3})/i.exec(s), b = /(\d{1,2})\s*\/\s*(\d{1,2})/.exec(s);
  if (a) { d = +a[1]; m = MON.indexOf(a[2].toLowerCase()); } else if (b) { d = +b[1]; m = +b[2] - 1; }
  if (d == null || m == null || m < 0) return null;
  const today = sydDate(new Date()), y = +today.slice(0, 4);
  for (const yy of [y, y + 1]) { const iso = `${yy}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (iso >= today) return iso; }
  return null;
}

/* ---------- Drive ---------- */
const FOLDER = 'application/vnd.google-apps.folder';
async function driveFolder(name: string, parent: string) {
  return gfetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,webViewLink', { method: 'POST', body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) }) as Promise<{ id: string; webViewLink: string }>;
}
async function childFolders(parent: string) {
  const q = new URLSearchParams({ q: `'${parent}' in parents and mimeType='${FOLDER}' and trashed=false`, fields: 'files(id,name)', pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' });
  return ((await gfetch(`https://www.googleapis.com/drive/v3/files?${q}`)).files || []) as { id: string; name: string }[];
}
/** 2026-2027 › <agency folder> › <address> with one subfolder per deliverable (Photos & drone has High Res and Low Res). */
export async function makeJobFolder(agency: string, title: string, list: Card[]) {
  const root = (await getGoogle())?.settings?.driveFolderId;
  if (!root) return null;
  const kids = await childFolders(root), a = agency.toLowerCase();
  const agencyF = kids.find((k) => k.name.toLowerCase() === a) || kids.find((k) => k.name.toLowerCase().startsWith(a)) || (await driveFolder(agency, root));
  const job = await driveFolder(title, agencyF.id);
  const subs = [...new Set(list.map((c) => c.folder).filter(Boolean) as string[])].sort();
  for (const s of subs) {
    const f = await driveFolder(s, job.id);
    if (s.startsWith('1 Photos')) { await driveFolder('High Res', f.id); await driveFolder('Low Res', f.id); }
  }
  return job.webViewLink || `https://drive.google.com/drive/folders/${job.id}`;
}
