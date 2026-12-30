import { type NextRequest } from 'next/server';
import { Zip, ZipPassThrough } from 'fflate';
import { getMe } from '@/lib/session';
import { googleAccessToken } from '@/lib/google';
import { folderForJob, filesOfSet, setsFor, type MSet } from '@/lib/media';

export const maxDuration = 300;

// GET /api/media/zip?job=<id>&set=hi|lo|plan|video|social|ads → one zip of that set, streamed straight from Drive.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return new Response('Sign in again.', { status: 401 });
  const q = request.nextUrl.searchParams, set = q.get('set') || 'hi';
  if (!['hi', 'lo', 'plan', 'video', 'social', 'ads'].includes(set)) return new Response('Bad request', { status: 400 });
  const job = await folderForJob(me, q.get('job') || '').catch(() => null);
  if (!job?.folder) return new Response('Not found', { status: 404 });
  const may = await setsFor(me, q.get('job') || '');
  if (may && !may.has((set === 'hi' || set === 'lo' ? 'photos' : set) as MSet)) return new Response('Nothing to download yet', { status: 404 });
  const token = await googleAccessToken();
  if (!token) return new Response('Google is not connected', { status: 503 });
  const files = await filesOfSet(job.folder, set);
  if (!files.length) return new Response('Nothing to download yet', { status: 404 });
  const label = { hi: 'High res', lo: 'Low res', plan: 'Floor plan', video: 'Video', social: 'Social', ads: 'Ads' }[set];

  const stream = new ReadableStream<Uint8Array>({
    async start(ctl) {
      const zip = new Zip((err, chunk, final) => { if (err) { ctl.error(err); return; } ctl.enqueue(chunk); if (final) ctl.close(); });
      const used = new Set<string>();
      for (const f of files) {
        let name = f.name; for (let i = 2; used.has(name); i++) name = f.name.replace(/(\.[^.]+)?$/, ` (${i})$1`); used.add(name);
        const entry = new ZipPassThrough(name); zip.add(entry);
        const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
        if (!r.ok || !r.body) { entry.push(new Uint8Array(0), true); continue; }
        const rd = r.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; entry.push(value); }
        entry.push(new Uint8Array(0), true);
      }
      zip.end();
    },
  });
  return new Response(stream, { headers: {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${job.title} - ${label}.zip`)}`,
    'Cache-Control': 'private, no-store',
  } });
}
