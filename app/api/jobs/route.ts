import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { notionReady, getPage, patchPage, jobOf, agencyOf, statusOf, text } from '@/lib/notion';
import { sendMail } from '@/lib/google';

// What an agent does in the dashboard, written back to the Portal Project Tracker in Notion.
//   approve: a deliverable waiting on the agent → Done (Approved by Agent)
//   change:  a deliverable waiting on the agent → Fix needed, with their note in Agent feedback
//   sold:    the job → Sold
//   fixed:   (team) a Fix needed deliverable → With agent again, and the agent is emailed
export async function POST(request: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  if (!notionReady()) return NextResponse.json({ error: 'Notion is not connected yet.' }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { action?: string; id?: string; note?: string; price?: number; share?: boolean };
  const { action, id, note } = body;
  if (action === 'cover') {
    // team picks the listing's cover photo (stored by file name on the job)
    if (me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
    if (!id || !/^[0-9a-f-]{32,36}$/i.test(id)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
    try {
      await patchPage(id, { 'Cover photo': { rich_text: note ? [{ type: 'text', text: { content: String(note).slice(0, 300) } }] : [] } });
      return NextResponse.json({ ok: true });
    } catch (e) { console.error('cover failed', e); return NextResponse.json({ error: 'Could not save the cover photo.' }, { status: 502 }); }
  }
  if (action === 'fixed') {
    if (me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
    if (!id || !/^[0-9a-f-]{32,36}$/i.test(id)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
    try {
      const page = await getPage(id);
      const asked = text(page.properties['Agent feedback']), item = text(page.properties['Deliverable']) || 'media';
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
      await patchPage(id, { Status: { status: { name: 'With agent' } }, 'Sent for review': { date: { start: today } }, 'Agent feedback': { rich_text: [] } });
      const jobId = jobOf(page), job = jobId ? await getPage(jobId) : null;
      const to = job?.properties['Agent email']?.email || '', who = (text(job?.properties['Agent']) || '').split(' ')[0];
      const addr = job ? [text(job.properties['Address']), text(job.properties['Suburb'])].filter(Boolean).join(', ').replace(/, ([^,]+), \1$/, ', $1') : '';
      if (!to) return NextResponse.json({ ok: true, emailed: false, why: 'There is no agent email on this job.' });
      const why = await sendMail(to, `Your change is done: ${addr || item}`, [
        `Hi${who ? ' ' + who : ''},`, '',
        `The change you asked for on the ${item.toLowerCase()} for ${addr || 'your listing'} is done.`,
        asked ? `\nYou asked: ${asked.replace(/^[^:]{1,60}:\s*/, '')}\n` : '',
        `Have a look and approve it in the portal:`, `https://portal.carboncommon.com.au/#listing-${jobId}`, '',
        'Thanks,', 'Carbon Common', '0478 107 244 · hello@carboncommon.com.au',
      ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n'));
      if (!why) await patchPage(id, { 'Review email': { date: { start: new Date().toISOString() } } }).catch(() => null);
      return NextResponse.json({ ok: true, emailed: !why, to, why });
    } catch (e) { console.error('fixed failed', e); return NextResponse.json({ error: 'Could not update Notion. Try again.' }, { status: 502 }); }
  }
  if (!action || !id || !/^[0-9a-f-]{32,36}$/i.test(id)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });

  try {
    // The job this touches, and whether this person may touch it.
    const page = await getPage(id);
    const jobId = action === 'sold' ? id : jobOf(page);
    if (!jobId) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const job = action === 'sold' ? page : await getPage(jobId);
    if (me.role !== 'team' && agencyOf(job) !== me.agency?.notion) return NextResponse.json({ error: 'Not yours' }, { status: 403 });

    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    if (action === 'approve') {
      if (statusOf(page) !== 'With agent') return NextResponse.json({ ok: true, unchanged: true });
      await patchPage(id, {
        Status: { status: { name: 'Done' } },
        'Approved by': { select: { name: me.role === 'team' ? 'Team' : 'Agent' } },
        'Approved on': { date: { start: today } },
      });
    } else if (action === 'change') {
      const words = (note || '').trim().slice(0, 1800) || 'The agent asked for a change in the portal.';
      await patchPage(id, {
        Status: { status: { name: 'Fix needed' } },
        'Review email': { date: null },
        'Agent feedback': { rich_text: [{ text: { content: `${me.name}: ${words}` } }] },
      });
    } else if (action === 'sold') {
      // The sale price is for the Just Sold reel; the agent can choose not to share it
      const b2 = body as { price?: unknown; share?: unknown };
      const price = typeof b2.price === 'number' && b2.price > 0 && b2.price < 1e9 ? Math.round(b2.price) : null;
      const share = b2.share !== false && price != null;
      const today2 = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
      await patchPage(id, { Stage: { status: { name: 'Sold' } }, 'Sold on': { date: { start: today2 } },
        'Sold price': { number: share ? price : null }, 'Price on reel': { select: { name: share ? 'Show the price' : 'Don\'t share the price' } } });
    } else {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('jobs action failed', e);
    return NextResponse.json({ error: 'Could not update Notion. Try again.' }, { status: 502 });
  }
}
