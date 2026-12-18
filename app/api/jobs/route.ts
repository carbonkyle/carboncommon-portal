import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { notionReady, getPage, patchPage, jobOf, agencyOf, statusOf } from '@/lib/notion';

// What an agent does in the dashboard, written back to the Portal Project Tracker in Notion.
//   approve: a deliverable waiting on the agent → Done (Approved by Agent)
//   change:  a deliverable waiting on the agent → Fix needed, with their note in Agent feedback
//   sold:    the job → Sold
export async function POST(request: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  if (!notionReady()) return NextResponse.json({ error: 'Notion is not connected yet.' }, { status: 503 });
  const { action, id, note } = (await request.json().catch(() => ({}))) as { action?: string; id?: string; note?: string };
  if (action === 'cover') {
    // team picks the listing's cover photo (stored by file name on the job)
    if (me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
    if (!id || !/^[0-9a-f-]{32,36}$/i.test(id)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
    try {
      await patchPage(id, { 'Cover photo': { rich_text: note ? [{ type: 'text', text: { content: String(note).slice(0, 300) } }] : [] } });
      return NextResponse.json({ ok: true });
    } catch (e) { console.error('cover failed', e); return NextResponse.json({ error: 'Could not save the cover photo.' }, { status: 502 }); }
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
        'Agent feedback': { rich_text: [{ text: { content: `${me.name}: ${words}` } }] },
      });
    } else if (action === 'sold') {
      await patchPage(id, { Stage: { status: { name: 'Sold' } } });
    } else {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('jobs action failed', e);
    return NextResponse.json({ error: 'Could not update Notion. Try again.' }, { status: 502 });
  }
}
