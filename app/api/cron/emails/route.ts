import { NextResponse, type NextRequest } from 'next/server';
import { notionReady, queryAll, patchPage, text, deliverableFromPage, sendTicked, DELIVERABLES_DB, JOBS_DB, type Page } from '@/lib/notion';
import { sendMail } from '@/lib/google';
import { campaignIdOf, campaignStats } from '@/lib/meta';
import { liveEmail, finalEmail } from '@/lib/emails';

export const maxDuration = 120;

// Every 10 minutes. Sends each email once and stamps it in Notion:
//   (review emails are not sent from here: the team clicks Notify on the listing, one email for everything new)
//   campaign live: the job's Meta campaign is running and showing (Jobs → Live email)
//   final report: the campaign's end date has passed (Jobs → Final email)
// Only things changed after this went live count, so old jobs don't trigger emails.
const FROM = '2026-12-21T05:00:00.000Z';
const STOP = /Reconnect|Gmail API|not connected/;
const sydToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
const dmy = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

export async function GET(request: NextRequest) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}` || !process.env.CRON_SECRET) return new Response('Unauthorised', { status: 401 });
  if (!notionReady()) return NextResponse.json({ skipped: 'Notion not connected' });
  const out: { what: string; job: string; result: string }[] = [], now = new Date().toISOString();
  const send = async (what: string, job: Page, mail: { subject: string; text: string }) => {
    const to = job.properties['Agent email']?.email || '', addr = text(job.properties['Address']);
    if (!to) { out.push({ what, job: addr, result: 'no agent email on the job' }); return 'skip'; }
    const why = await sendMail(to, mail.subject, mail.text);
    out.push({ what, job: addr, result: why || `emailed ${to}` });
    return why ? (STOP.test(why) ? 'stop' : 'fail') : 'ok';
  };

  // 1. Anything ticked "On dashboard" in Notion goes on the agent's dashboard. No email: the team sends that with Notify.
  const ticked = (await queryAll(DELIVERABLES_DB, { and: [
    { property: 'On dashboard', checkbox: { equals: true } },
    { or: ['To do', 'Editing', 'Fix needed'].map((s) => ({ property: 'Status', status: { equals: s } })) },
  ] })).map(deliverableFromPage);
  await sendTicked(ticked);

  // 2. Campaign live, and final report
  const jobs = await queryAll(JOBS_DB, { and: [
    { property: 'Meta campaign', url: { is_not_empty: true } },
    { property: 'Final email', date: { is_empty: true } },
    { timestamp: 'last_edited_time', last_edited_time: { on_or_after: FROM } },
  ] });
  const today = sydToday();
  for (const job of jobs) {
    const P = job.properties, id = campaignIdOf(P['Meta campaign']?.url || ''); if (!id) continue;
    const s = await campaignStats(id); if (!s) continue;
    const agent = text(P['Agent']), addr = text(P['Address']) || 'your listing', tier = P['Ad campaign']?.select?.name;
    const end = P['Ads end']?.date?.start || s.end;
    if (end && end < today && s.impr > 0) {
      const r = await send('final report', job, finalEmail({ agent, addr, impr: s.impr, reach: s.reach, clicks: s.clicks, enq: s.enq, id: job.id }));
      if (r === 'stop') break;
      if (r === 'ok') await patchPage(job.id, { 'Final email': { date: { start: now } }, ...(P['Live email']?.date ? {} : { 'Live email': { date: { start: now } } }) });
    } else if (!P['Live email']?.date && s.status === 'ACTIVE' && s.impr > 0) {
      const r = await send('campaign live', job, liveEmail({ agent, addr, tier, end: end ? dmy(end) : null, id: job.id }));
      if (r === 'stop') break;
      if (r === 'ok') await patchPage(job.id, { 'Live email': { date: { start: now } } });
    }
  }
  return NextResponse.json({ ticked: ticked.length, campaigns: jobs.length, out });
}
