import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { notionReady } from '@/lib/notion';
import { coverFirst, folderForJob, mediaFor, setsFor } from '@/lib/media';

// GET /api/media?job=<notion job id> → what's in that job's Drive folder (ids only; files come through /api/media/file).
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  if (!notionReady()) return NextResponse.json({ error: 'Notion is not connected yet.' }, { status: 503 });
  try {
    const job = await folderForJob(me, request.nextUrl.searchParams.get('job') || '');
    if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (!job.folder) return NextResponse.json({ media: null });
    const [{ media }, may] = await Promise.all([mediaFor(job.folder), setsFor(me, request.nextUrl.searchParams.get('job') || '')]);
    const { folder, ...all } = media;
    const rest = may ? { ...all, photos: may.has('photos') ? all.photos : [], hiCount: may.has('photos') ? all.hiCount : 0, loCount: may.has('photos') ? all.loCount : 0,
      plan: may.has('plan') ? all.plan : [], video: may.has('video') ? all.video : [], social: may.has('social') ? all.social : [], ads: may.has('ads') ? all.ads : [] } : all;
    return NextResponse.json({ media: { ...rest, photos: coverFirst(rest.photos, job.cover), cover: job.cover || '' }, folder: me.role === 'team' ? `https://drive.google.com/drive/folders/${folder}` : undefined });
  } catch (e) {
    console.error('media list failed', e);
    return NextResponse.json({ error: 'Could not read the Drive folder.' }, { status: 502 });
  }
}
