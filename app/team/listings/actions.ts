'use server';
import { revalidatePath } from 'next/cache';
import { requireTeam } from '@/lib/session';
import { getPage, patchPage, trashPage, deliverablesOf, jobFromPage, N } from '@/lib/notion';
import { eventsForJob, deleteEvent } from '@/lib/booking';
import { googleAccessToken } from '@/lib/google';
import { folderIdOf } from '@/lib/media';

type Res = { ok: true } | { ok: false; error: string };
const STAGES = ['Booked', 'Shot', 'Editing', 'With agent', 'Delivered', 'Sold', 'Cancelled'];
const done = (): Res => { revalidatePath('/team/listings'); return { ok: true }; };
const fail = (e: unknown, what: string): Res => { console.error(what, e); return { ok: false, error: `Could not ${what}. Try again.` }; };

async function dropEvents(id: string) {
  if (await googleAccessToken()) for (const ev of await eventsForJob(id).catch(() => [])) await deleteEvent(ev.id).catch(() => null);
}

export async function updateListing(id: string, v: { agency: string; agent: string; agentEmail: string; agentPhone: string; stage: string; invoice: string }): Promise<Res> {
  await requireTeam();
  if (!STAGES.includes(v.stage)) return { ok: false, error: 'Pick a stage.' };
  const inv = v.invoice.replace(/[$,\s]/g, '');
  if (inv && Number.isNaN(Number(inv))) return { ok: false, error: 'The invoice total should be a number.' };
  try {
    const before = jobFromPage(await getPage(id));
    await patchPage(id, {
      Agency: N.text(v.agency.trim()), Agent: N.text(v.agent.trim()), 'Agent email': N.email(v.agentEmail.trim()),
      'Agent phone': N.phone(v.agentPhone.trim()), Stage: N.status(v.stage), 'Invoice total': N.num(inv ? Math.round(Number(inv)) : null),
    });
    if (v.stage === 'Cancelled' && before.stage !== 'Cancelled') await dropEvents(id);
    return done();
  } catch (e) { return fail(e, 'save the listing'); }
}

export async function cancelListing(id: string): Promise<Res> {
  await requireTeam();
  try { await patchPage(id, { Stage: N.status('Cancelled') }); await dropEvents(id); return done(); }
  catch (e) { return fail(e, 'cancel the listing'); }
}

export async function restoreListing(id: string): Promise<Res> {
  await requireTeam();
  try { await patchPage(id, { Stage: N.status('Booked') }); return done(); }
  catch (e) { return fail(e, 'restore the listing'); }
}

/** Moves the job and its deliverable cards to Notion's trash, removes its calendar events, and optionally trashes its Drive folder. */
export async function deleteListing(id: string, withDrive: boolean): Promise<Res> {
  await requireTeam();
  try {
    const j = jobFromPage(await getPage(id));
    for (const d of await deliverablesOf(id)) await trashPage(d.id).catch(() => null);
    await dropEvents(id);
    if (withDrive) {
      const folder = folderIdOf(j.drive), token = folder && await googleAccessToken();
      if (folder && token) await fetch(`https://www.googleapis.com/drive/v3/files/${folder}?supportsAllDrives=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }),
      }).catch(() => null);
    }
    await trashPage(id);
    return done();
  } catch (e) { return fail(e, 'delete the listing'); }
}
