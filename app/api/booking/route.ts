import { sendMail } from '@/lib/google';
import { bookedEmail } from '@/lib/emails';
import { NextResponse, type NextRequest } from 'next/server';
import { ratesFor } from '@/lib/prices';
import { getMe, type Me } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { googleAccessToken } from '@/lib/google';
import {
  availability, cards, priceTotal, makeJobFolder, insertEventWithGuests, eventsForJob, patchEvent, deleteEvent,
  at, minuteOf, sunsetMinute, shootMinutes, needsDusk, parseLooseDate, sydDate, businessDays, TIMES, PKG_NAME, TIER, type Spec,
} from '@/lib/booking';
import {
  notionReady, createPage, patchPage, getPage, jobFromPage, deliverablesOf, N, JOBS_DB, DELIVERABLES_DB,
} from '@/lib/notion';

export const maxDuration = 60;
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function specFrom(b: Record<string, unknown>): Spec {
  const media: Spec['media'] = (['pm', 'sm', 'premium', 'rental', 'video'].includes(String(b.media)) ? String(b.media) : 'pm') as Spec['media'];
  const arr = (v: unknown) => (Array.isArray(v) ? v : String(v || '').split(',')).map(String).filter(Boolean);
  const social = media === 'premium' ? 'suite' : b.social === 'suite' ? 'suite' : 'none';
  return {
    media, social, sx: social === 'suite' ? arr(b.sx).filter((x) => x === 'agentpics') : [], post: b.post === 'auto' ? 'auto' : 'drive',
    ads: media !== 'rental' && (b.ads === true || b.ads === 'true' || b.ads === '1'), tier: Math.min(2, Math.max(0, Number(b.tier) || 0)),
    addons: arr(b.addons).filter((a) => ['dusk', 'iguide', 'auction', 'staging'].includes(a)), rooms: Math.min(20, Math.max(1, Number(b.rooms) || 1)),
  };
}
function specFromJob(j: ReturnType<typeof jobFromPage>): Spec {
  const media: Spec['media'] = ({ Essentials: 'pm', 'Sales Marketing': 'sm', Premium: 'premium', Rental: 'rental', 'Video only': 'video' } as Record<string, Spec['media']>)[j.pkg] || 'pm';
  const map: Record<string, string> = { Dusk: 'dusk', iGUIDE: 'iguide', 'Auction video': 'auction', 'Virtual staging': 'staging' };
  return {
    media, social: j.addons.includes('Social suite') || media === 'premium' ? 'suite' : 'none', sx: j.addons.includes('Agent photos') ? ['agentpics'] : [],
    post: 'drive', ads: !!j.camp, tier: Math.max(0, TIER.findIndex((t) => t.name === j.camp)), addons: j.addons.map((a) => map[a]).filter(Boolean), rooms: j.rooms || 1,
  };
}
async function mayTouch(me: Me, agency: string) { return me.role === 'team' || agency === me.agency?.notion; }
function ready() {
  if (!notionReady()) return 'Notion is not connected yet.';
  if (!process.env.GOOGLE_CLIENT_ID) return 'Google is not connected yet.';
  return null;
}

/* GET /api/booking?media=sm&addons=dusk,iguide&addr=…&from=2026-12-16&to=2027-01-30[&job=<id>]
   Free start times for each weekday in the range. */
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return err('Sign in again.', 401);
  const r = ready(); if (r) return err(r, 503);
  const q = Object.fromEntries(request.nextUrl.searchParams);
  const from = q.from, to = q.to;
  if (!ISO.test(from || '') || !ISO.test(to || '') || to < from) return err('Bad dates');
  const earliest = businessDays(sydDate(new Date()), 1), start = from < earliest ? earliest : from;   // from the next working day
  try {
    let spec = specFrom(q), addr = [q.addr, q.sub].filter(Boolean).join(', '), ignore: string | undefined;
    if (q.job) {
      const page = await getPage(q.job), j = jobFromPage(page);
      if (!(await mayTouch(me, j.agency))) return err('Not yours', 403);
      spec = specFromJob(j); addr = `${j.addr}, ${j.sub}`; ignore = q.job;
    }
    const av = await availability(spec, addr ? addr + ' NSW' : '', start, to, ignore);
    return NextResponse.json({ ...av, minutes: shootMinutes(spec), dusk: needsDusk(spec) });
  } catch (e) {
    console.error('availability failed', e);
    return err('Could not check the calendar. Try again in a minute.', 502);
  }
}

/* POST /api/booking — book a shoot: Notion job + cards, Drive folder, calendar events. */
export async function POST(request: NextRequest) {
  const me = await getMe();
  if (!me) return err('Sign in again.', 401);
  const r = ready(); if (r) return err(r, 503);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const spec = specFrom(b), date = String(b.date || ''), time = String(b.time || '');
  if (spec.media === 'video' && me.role !== 'team') return err('Video only is booked by Carbon Common. Call Kyle on 0478 107 244.', 403);
  const addr = String(b.addr || '').trim().slice(0, 200), sub = String(b.sub || '').trim().slice(0, 80);
  if (!addr || !sub) return err('Add the street address and suburb.');
  if (!ISO.test(date) || !TIMES.includes(time)) return err('Pick a day and time.');

  // Whose job: an agent books for their agency; the team picks one.
  let agency = me.agency;
  if (me.role === 'team' && b.agencyId) {
    const { data } = await supabaseAdmin().from('agencies').select('*').eq('id', String(b.agencyId)).maybeSingle();
    if (data) agency = { id: data.id, name: data.name, notion: ((data.details as { notion?: string } | null)?.notion || data.name).trim(), zone: data.zone, rates: (data.rates || {}) as Record<string, number>, agentRates: ((data.details as { agentRates?: Record<string, Record<string, number>> } | null)?.agentRates || {}) };
  }
  if (!agency) return err(me.role === 'team' ? 'Pick which agency this is for.' : 'Your account is not linked to an agency yet. Call Kyle on 0478 107 244.');

  try {
    // Still free? (Someone may have booked it while this person was filling in the form.)
    const av = await availability(spec, `${addr}, ${sub} NSW`, date, date);
    if (!(av.days[date] || []).includes(time)) return err('That time has just been taken. Pick another one.', 409);

    const startMin = minuteOf(time), endMin = startMin + shootMinutes(spec), dusk = needsDusk(spec);
    const duskMin = dusk ? sunsetMinute(date) - 20 : null;
    const auctionIso = spec.addons.includes('auction') ? parseLooseDate(String(b.auction || '')) : null;
    const list = cards(spec, date, auctionIso), title = `${addr}, ${sub}`;
    const whoEmail = me.role === 'agent' ? me.email : String(b.agentEmail || '').trim() || me.email;   // per-agent prices follow the agent the shoot is for
    const total = priceTotal(spec, agency.zone, ratesFor(agency.rates, agency.agentRates, whoEmail) as Record<string, number>);
    const addonNames = [
      ...(spec.social === 'suite' ? ['Social suite'] : []), ...(spec.sx.includes('agentpics') ? ['Agent photos'] : []),
      ...(dusk ? ['Dusk'] : []), ...(spec.media === 'premium' || spec.addons.includes('iguide') ? ['iGUIDE'] : []),
      ...(spec.addons.includes('auction') ? ['Auction video'] : []), ...(spec.addons.includes('staging') ? ['Virtual staging'] : []),
    ];
    const agentName = String(b.agent || '').trim().slice(0, 80) || (me.role !== 'team' ? me.name : '');
    const agentPhone = String(b.mobile || '').trim().slice(0, 30) || (me.role !== 'team' ? me.phone || '' : '');
    const notes = [String(b.access || ''), String(b.notes || '')].map((s) => s.trim()).filter(Boolean).join('. ').slice(0, 1800);

    // 1. The job in Notion
    const job = await createPage(JOBS_DB, {
      Address: N.title(title), Suburb: N.text(sub), Agency: N.text(agency.notion), Agent: N.text(agentName),
      'Agent phone': N.phone(agentPhone), 'Agent email': N.email(me.role !== 'team' ? me.email : String(b.agentEmail || '').trim().slice(0, 120)),
      Package: N.select(PKG_NAME[spec.media]), 'Add-ons': N.multi(addonNames), 'Ad campaign': N.select(spec.ads ? TIER[spec.tier].name : null),
      'Staging rooms': N.num(spec.addons.includes('staging') ? spec.rooms : null),
      Shoot: N.date(at(date, startMin), at(date, endMin)), 'Dusk visit': N.date(duskMin != null ? at(date, duskMin) : null, duskMin != null ? at(date, duskMin + 45) : null),
      'Auction date': N.date(auctionIso), 'Access notes': N.text(notes), 'Invoice total': N.num(total),
      Stage: N.status('Booked'), Source: N.select('Portal'), 'Portal ID': N.text(`booked by ${me.email}`),
    });
    // 2. One card per deliverable, unassigned
    for (const c of list) {
      await createPage(DELIVERABLES_DB, { Deliverable: N.title(c.name), Type: N.select(c.type), Job: N.rel([job.id]), Due: N.date(c.due), Status: N.status('To do') });
    }
    // 3. Drive folder (best effort: the booking stands even if Drive hiccups)
    let drive: string | null = null;
    try { drive = await makeJobFolder(agency.name, title, list); } catch (e) { console.error('drive folder failed', e); }
    if (drive) await patchPage(job.id, { 'Drive folder': N.url(drive) }).catch(() => null);
    // 4. Calendar: the shoot, and the dusk visit
    // The agent sees this too, so the team-only links go last
    const desc = [
      `${agency.name}${agentName ? ' · ' + agentName : ''}${agentPhone ? ' · ' + agentPhone : ''}`,
      `${PKG_NAME[spec.media]}${addonNames.length ? ' + ' + addonNames.join(', ') : ''}${spec.ads ? ' · ' + TIER[spec.tier].name + ' ads' : ''}`,
      notes ? `Access: ${notes}` : null, `See it in the portal: https://portal.carboncommon.com.au/#listing-${job.id}`,
      'Questions or changes: Kyle, 0478 107 244, hello@carboncommon.com.au',
      '', 'Carbon Common team only:', `Notion: ${job.url}`, drive && `Drive: ${drive}`,
    ].filter((x): x is string => typeof x === 'string').join('\n');
    const agentEmail = me.role !== 'team' ? me.email : String(b.agentEmail || '').trim().slice(0, 120);
    const priv = { private: { cc_job: job.id, cc_kind: 'shoot' } };
    await insertEventWithGuests({ summary: `📸 ${title} — ${PKG_NAME[spec.media]}`, location: `${addr}, ${sub} NSW`, description: desc,
      start: { dateTime: at(date, startMin) }, end: { dateTime: at(date, endMin) }, extendedProperties: priv }, agentEmail);
    if (duskMin != null) await insertEventWithGuests({ summary: `🌅 Dusk — ${title}`, location: `${addr}, ${sub} NSW`, description: desc,
      start: { dateTime: at(date, duskMin) }, end: { dateTime: at(date, duskMin + 45) }, extendedProperties: { private: { cc_job: job.id, cc_kind: 'dusk' } } }, agentEmail);

    // 5. Booking confirmed email to the agent (best effort)
    if (agentEmail) {
      const clock = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
      const dayName = new Date(date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
      const mail = bookedEmail({ agent: agentName, addr: title, when: `${dayName} at ${clock(startMin)}`, dusk: duskMin != null ? clock(duskMin) : undefined,
        pkg: PKG_NAME[spec.media], extras: addonNames, ads: spec.ads ? TIER[spec.tier].name : undefined, total, access: notes, id: job.id });
      const why = await sendMail(agentEmail, mail.subject, mail.text).catch((e) => String(e));
      if (!why) await patchPage(job.id, { 'Booked email': N.date(new Date().toISOString()) }).catch(() => null);
      else console.error('booking email not sent:', why);
    }
    return NextResponse.json({ ok: true, id: job.id, total, drive });
  } catch (e) {
    console.error('booking failed', e);
    return err('The booking did not go through. Try again, or call Kyle on 0478 107 244.', 502);
  }
}

/* PATCH /api/booking { id, date, time } — move a shoot (agents: more than 24 hours before it). */
export async function PATCH(request: NextRequest) {
  const me = await getMe();
  if (!me) return err('Sign in again.', 401);
  const r = ready(); if (r) return err(r, 503);
  const { id, date, time } = (await request.json().catch(() => ({}))) as { id?: string; date?: string; time?: string };
  if (!id || !ISO.test(date || '') || !TIMES.includes(time || '')) return err('Pick a day and time.');
  try {
    const j = jobFromPage(await getPage(id));
    if (!(await mayTouch(me, j.agency))) return err('Not yours', 403);
    if (me.role !== 'team' && j.shoot && new Date(j.shoot.start).getTime() - Date.now() < 864e5) return err('Shoots can only be moved more than a day ahead. Call Kyle on 0478 107 244.', 409);
    const spec = specFromJob(j);
    const av = await availability(spec, `${j.addr}, ${j.sub} NSW`, date!, date!, id);
    if (!(av.days[date!] || []).includes(time!)) return err('That time is not free. Pick another one.', 409);
    const s = minuteOf(time!), e = s + shootMinutes(spec), duskMin = needsDusk(spec) ? sunsetMinute(date!) - 20 : null;
    await patchPage(id, { Shoot: N.date(at(date!, s), at(date!, e)), 'Dusk visit': N.date(duskMin != null ? at(date!, duskMin) : null, duskMin != null ? at(date!, duskMin + 45) : null) });
    // New due dates for anything not finished
    const fresh = cards(spec, date!, j.auction);
    for (const d of await deliverablesOf(id)) {
      if (d.status === 'Done') continue;
      const c = fresh.find((x) => x.type === d.type);
      if (c) await patchPage(d.id, { Due: N.date(c.due) });
    }
    for (const ev of await eventsForJob(id)) {
      const kind = ev.extendedProperties?.private?.cc_kind;
      if (kind === 'dusk' && duskMin != null) await patchEvent(ev.id, { start: { dateTime: at(date!, duskMin) }, end: { dateTime: at(date!, duskMin + 45) } });
      else if (kind === 'shoot') await patchEvent(ev.id, { start: { dateTime: at(date!, s) }, end: { dateTime: at(date!, e) } });
    }
    return NextResponse.json({ ok: true });
  } catch (e2) {
    console.error('reschedule failed', e2);
    return err('Could not move the shoot. Try again, or call Kyle on 0478 107 244.', 502);
  }
}

/* DELETE /api/booking { id } — cancel: job goes to Cancelled and comes off the calendar. */
export async function DELETE(request: NextRequest) {
  const me = await getMe();
  if (!me) return err('Sign in again.', 401);
  const r = ready(); if (r) return err(r, 503);
  const { id } = (await request.json().catch(() => ({}))) as { id?: string };
  if (!id) return err('Bad request');
  try {
    const j = jobFromPage(await getPage(id));
    if (!(await mayTouch(me, j.agency))) return err('Not yours', 403);
    if (me.role !== 'team' && j.shoot && new Date(j.shoot.start).getTime() - Date.now() < 864e5) return err('Shoots can only be cancelled more than a day ahead. Call Kyle on 0478 107 244.', 409);
    await patchPage(id, { Stage: N.status('Cancelled') });
    if (await googleAccessToken()) for (const ev of await eventsForJob(id)) await deleteEvent(ev.id).catch(() => null);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('cancel failed', e);
    return err('Could not cancel. Try again, or call Kyle on 0478 107 244.', 502);
  }
}
