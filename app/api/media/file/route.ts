import { type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { googleAccessToken } from '@/lib/google';
import { folderForJob, mediaFor } from '@/lib/media';

// GET /api/media/file?job=<id>&f=<drive file id>&size=s|l|dl
//   s, l: a preview image (Drive's thumbnail, any file type: photos, PDFs, videos)
//   dl:   the original file, as a download
// The file must sit inside that job's Drive folder, and the job must be the person's.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return new Response('Sign in again.', { status: 401 });
  const q = request.nextUrl.searchParams, f = q.get('f') || '', size = q.get('size') || 's';
  const job = await folderForJob(me, q.get('job') || '').catch(() => null);
  if (!job?.folder) return new Response('Not found', { status: 404 });
  const { ids } = await mediaFor(job.folder);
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
  const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${f}?fields=thumbnailLink,mimeType&supportsAllDrives=true`, { headers: auth }).then((r) => r.json());
  if (!meta.thumbnailLink) return new Response('No preview yet', { status: 404 });
  const px = size === 'l' ? 2000 : 640;
  const r = await fetch(String(meta.thumbnailLink).replace(/=s\d+$/, `=s${px}`), { headers: auth });
  if (!r.ok || !r.body) return new Response('No preview yet', { status: 404 });
  return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
}
