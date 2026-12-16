import { NextResponse, type NextRequest } from 'next/server';
import { notionReady, jobsShootingOn, patchPage } from '@/lib/notion';
import { smsReady, sendSms, morningText, auMobile } from '@/lib/sms';

export const maxDuration = 60;

// Vercel runs this a few times each morning (UTC); it only sends at 7am Sydney time, once per job.
export async function GET(request: NextRequest) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}` || !process.env.CRON_SECRET) return new Response('Unauthorised', { status: 401 });
  const now = new Date();
  const hour = +now.toLocaleString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', hour12: false });
  const force = request.nextUrl.searchParams.get('force') === '1';
  if (hour !== 7 && !force) return NextResponse.json({ skipped: `It's ${hour}:00 in Sydney` });
  if (!notionReady() || !smsReady()) return NextResponse.json({ skipped: 'Notion or SMS not connected' });
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const jobs = await jobsShootingOn(today), out: { addr: string; result: string }[] = [];
  for (const j of jobs) {
    if (j.texted && j.texted.slice(0, 10) === today) { out.push({ addr: j.addr, result: 'already sent' }); continue; }
    if (!auMobile(j.phone)) { out.push({ addr: j.addr, result: 'no mobile on the job' }); continue; }
    try {
      await sendSms(j.phone, morningText(j.agent, j.addr, j.start));
      await patchPage(j.id, { 'Morning text': { date: { start: now.toISOString() } } });
      out.push({ addr: j.addr, result: 'sent' });
    } catch (e) { console.error('morning text failed', j.addr, e); out.push({ addr: j.addr, result: 'failed' }); }
  }
  return NextResponse.json({ today, out });
}
