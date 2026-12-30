import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { notionReady, getPage, patchPage, jobOf, agencyOf, statusOf, text, deliverablesOf, deliverableFromPage, sendProps, sendTicked, notTold } from '@/lib/notion';
import { notifyEmail } from '@/lib/emails';
import { sendMail } from '@/lib/google';

// What an agent does in the dashboard, written back to the Portal Project Tracker in Notion.
//   approve: a deliverable waiting on the agent → Done (Approved by Agent)
//   change:  a deliverable waiting on the agent → Fix needed, with their note in Agent feedback
//   sold:    the job → Sold
//   send:    (team) a deliverable goes on the agent's dashboard (With agent). No email. unsend takes it back off
//   notify:  (team) one email to the agent about everything new on the listing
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
  if (action === 'send' || action === 'unsend') {
    // the team's tick: on or off the agent's dashboard. Never emails.
    if (me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
    if (!id || !/^[0-9a-f-]{32,36}$/i.test(id)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
    try {
      const d = deliverableFromPage(await getPage(id));
      if (action === 'send') {
        if (d.type === 'iGUIDE' && !d.files) return NextResponse.json({ error: 'Paste the iGUIDE link into Files on its card in Notion first.' }, { status: 409 });
        if (['With agent', 'Done'].includes(d.status)) return NextResponse.json({ ok: true, unchanged: true });
        await patchPage(id, sendProps(d));
      } else {
        if (d.emailed || !notTold(d)) return NextResponse.json({ error: 'The agent already knows about this one, so it stays on their dashboard.' }, { status: 409 });
        await patchPage(id, { 'On dashboard': { checkbox: false }, Status: { status: { name: 'Editing' } }, 'Sent for review': { date: null }, 'Approved on': { date: null } });
      }
      return NextResponse.json({ ok: true });
    } catch (e) { console.error('send failed', e); return NextResponse.json({ error: 'Could not update Notion. Try again.' }, { status: 502 }); }
  }
  if (action === 'notify') {
    // one email about everything on the dashboard the agent hasn't been told about, then the list starts again
    if (me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
    if (!id || !/^[0-9a-f-]{32,36}$/i.test(id)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
    try {
      const job = await getPage(id), items = await deliverablesOf(id);
      await sendTicked(items);
      const fresh = items.filter(notTold);
      if (!fresh.length) return NextResponse.json({ error: 'There is nothing new to tell them about.' }, { status: 409 });
      const to = job.properties['Agent email']?.email || '';
      if (!to) return NextResponse.json({ error: 'There is no agent email on this job. Add it in Team back end, Listings.' }, { status: 409 });
      const mail = notifyEmail({ agent: text(job.properties['Agent']), addr: text(job.properties['Address']) || 'your listing', id,
        review: fresh.filter((d) => !['Ads', 'iGUIDE'].includes(d.type)).map((d) => d.name), ads: fresh.some((d) => d.type === 'Ads'), guide: fresh.some((d) => d.type === 'iGUIDE') });
      const why = await sendMail(to, mail.subject, mail.text);
      if (why) return NextResponse.json({ error: `The email did not go: ${why}` }, { status: 502 });
      const now = new Date().toISOString();
      await Promise.all(fresh.map((d) => patchPage(d.id, { 'Review email': { date: { start: now } } })));
      return NextResponse.json({ ok: true, to, ids: fresh.map((d) => d.id) });
    } catch (e) { console.error('notify failed', e); return NextResponse.json({ error: 'Could not finish that. Check Notion before trying again.' }, { status: 502 }); }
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
        'Review email': { date: null }, 'On dashboard': { checkbox: false },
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
