import { type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { googleAccessToken } from '@/lib/google';
import { folderForJob, mediaFor } from '@/lib/media';

// GET /api/media/file?job=<id>&f=<drive file id>&size=s|l|dl
//   s, l: a preview image (Drive's thumbnail, any file type: photos, PDFs, videos)
//   dl:   the original file, as a download
// The file must sit inside that job's Drive folder, and the job must be the person's.
// Small in-memory caches so each image request skips the Notion and Drive lookups it already did.
const jobs = new Map<string, { at: number; folder: string | null }>();
const thumbs = new Map<string, { at: number; link: string }>();
const JOB_TTL = 5 * 60e3, THUMB_TTL = 30 * 60e3;
async function jobFolder(me: NonNullable<Awaited<ReturnType<typeof getMe>>>, id: string) {
  const k = `${me.email}|${id}`, hit = jobs.get(k);
  if (hit && Date.now() - hit.at < JOB_TTL) return hit.folder;
  const j = await folderForJob(me, id).catch(() => null), folder = j?.folder || null;
  jobs.set(k, { at: Date.now(), folder });
  return folder;
}

export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return new Response('Sign in again.', { status: 401 });
  const q = request.nextUrl.searchParams, f = q.get('f') || '', size = q.get('size') || 's';
  const folder = await jobFolder(me, q.get('job') || '');
  if (!folder) return new Response('Not found', { status: 404 });
  const { ids } = await mediaFor(folder);
  if (!ids.has(f)) return new Response('Not found', { status: 404 });
  const token = await googleAccessToken();
  if (!token) return new Response('Google is not connected', { status: 503 });
  const auth = { Authorization: `Bearer ${token}` };

  if (size === 'dl') {
    const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${f}?fields=name,mimeType,size&supportsAllDrives=true`, { headers: auth }).then((r) => r.json());
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f}?alt=media&supportsAllDrives=true`, { headers: auth });
    if (!r.ok || !r.body) return new Response('Could not fetch the file', { status: 502 });
    return new Response(r.body, { headers: {
      'Content-Type': meta.mimeType || 'application/octet-stream',
      ...(meta.size ? { 'Content-Length': String(meta.size) } : {}),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.name || 'file')}`,
      'Cache-Control': 'private, max-age=600',
    } });
  }
  let link = thumbs.get(f);
  if (!link || Date.now() - link.at > THUMB_TTL) {
    const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${f}?fields=thumbnailLink&supportsAllDrives=true`, { headers: auth }).then((r) => r.json());
    if (!meta.thumbnailLink) return new Response('No preview yet', { status: 404 });
    link = { at: Date.now(), link: String(meta.thumbnailLink) }; thumbs.set(f, link);
  }
  const px = size === 'l' ? 2000 : size === 'm' ? 1600 : 640;   // s: grid tiles, m: lightbox, l: full size
  let r = await fetch(link.link.replace(/=s\d+$/, `=s${px}`), { headers: auth });
  if (!r.ok) { thumbs.delete(f); r = await fetch(link.link.replace(/=s\d+$/, `=s${px}`)); }
  if (!r.ok || !r.body) return new Response('No preview yet', { status: 404 });
  return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'private, max-age=604800, immutable' } });
}
