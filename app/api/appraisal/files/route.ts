import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { SUPABASE_KEY } from '@/lib/supabase/env';
import { sendMail } from '@/lib/google';

// The agency's own appraisal documents, kept in a private Supabase Storage bucket under agencies/<agency id>/.
// Files go straight from the browser to Storage with a one-time signed upload link, so big PDFs aren't limited by Vercel.
const BUCKET = 'agency-files';
const OK = /\.(pdf|docx?|pptx?|key|pages)$/i, MAX = 50 * 1024 * 1024;
let bucketReady = false;

async function bucket() {
  if (bucketReady) return;
  const s = supabaseAdmin().storage;
  const { data } = await s.getBucket(BUCKET);
  if (!data) await s.createBucket(BUCKET, { public: false, fileSizeLimit: MAX });
  bucketReady = true;
}
async function whose(request: NextRequest) {
  const me = await getMe();
  if (!me) return { err: NextResponse.json({ error: 'Sign in again.' }, { status: 401 }) };
  const want = request.nextUrl.searchParams.get('agency');
  const agency = me.role === 'team' && want ? want : me.agency?.id;
  if (!agency || !/^[0-9a-f-]{36}$/i.test(agency)) return { err: NextResponse.json({ error: me.role === 'team' ? 'Pick an agency.' : 'Your account is not linked to an agency yet.' }, { status: 400 }) };
  return { me, agency, dir: `agencies/${agency}` };
}
const nameOf = (path: string) => path.split('/').pop()!.replace(/^\d+__/, '');
const owns = (dir: string, path: string) => path.startsWith(dir + '/') && !path.includes('..');

/* GET: the list, or ?file=<path> to open one */
export async function GET(request: NextRequest) {
  const w = await whose(request); if ('err' in w) return w.err;
  await bucket();
  const s = supabaseAdmin().storage.from(BUCKET), file = request.nextUrl.searchParams.get('file');
  if (file) {
    if (!owns(w.dir, file)) return new Response('Not found', { status: 404 });
    const dl = request.nextUrl.searchParams.get('dl') === '1';
    const { data, error } = await s.createSignedUrl(file, 120, dl ? { download: nameOf(file) } : undefined);
    if (error || !data) return new Response('Not found', { status: 404 });
    return NextResponse.redirect(data.signedUrl);
  }
  const { data, error } = await s.list(w.dir, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) return NextResponse.json({ error: 'Could not load the files.' }, { status: 502 });
  let req: unknown = null;
  if ((data || []).some((f) => f.name === '_request.json')) {
    const { data: blob } = await s.download(`${w.dir}/_request.json`);
    if (blob) req = JSON.parse(await blob.text().catch(() => 'null'));
  }
  const files = (data || []).filter((f) => f.id && !f.name.startsWith('_')).map((f) => ({ path: `${w.dir}/${f.name}`, name: nameOf(f.name), size: (f.metadata as { size?: number } | null)?.size || 0, at: f.created_at }));
  return NextResponse.json({ files, request: req });
}

/* POST { name, size }: a signed link to upload one file */
export async function POST(request: NextRequest) {
  const w = await whose(request); if ('err' in w) return w.err;
  const { name, size } = (await request.json().catch(() => ({}))) as { name?: string; size?: number };
  const clean = String(name || '').replace(/[^\p{L}\p{N} ._()-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!clean || !OK.test(clean)) return NextResponse.json({ error: 'Upload a PDF, Word, PowerPoint, Keynote or Pages file.' }, { status: 400 });
  if (!size || size > MAX) return NextResponse.json({ error: 'That file is over 50 MB. Export a smaller PDF and try again.' }, { status: 400 });
  await bucket();
  if (w.me.role === 'team') await supabaseAdmin().storage.from(BUCKET).remove([`${w.dir}/_request.json`]).catch(() => null);
  const path = `${w.dir}/${Date.now()}__${clean}`;
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: 'Could not start the upload. Try again.' }, { status: 502 });
  return NextResponse.json({ url: data.signedUrl, path, key: SUPABASE_KEY });   // the public key Supabase's gateway asks for
}

/* DELETE ?file=<path> */
export async function DELETE(request: NextRequest) {
  const w = await whose(request); if ('err' in w) return w.err;
  const file = request.nextUrl.searchParams.get('file') || '';
  if (!owns(w.dir, file)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { error } = await supabaseAdmin().storage.from(BUCKET).remove([file]);
  if (error) return NextResponse.json({ error: 'Could not delete it. Try again.' }, { status: 502 });
  return NextResponse.json({ ok: true });
}

/* PUT { notes }: ask us to make one. PUT ?done=1 (team): clear the request */
export async function PUT(request: NextRequest) {
  const w = await whose(request); if ('err' in w) return w.err;
  await bucket();
  const s = supabaseAdmin().storage.from(BUCKET), path = `${w.dir}/_request.json`;
  if (request.nextUrl.searchParams.get('done') === '1') {
    if (w.me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
    await s.remove([path]); return NextResponse.json({ ok: true });
  }
  const { notes } = (await request.json().catch(() => ({}))) as { notes?: string };
  const { data: ag } = await supabaseAdmin().from('agencies').select('name').eq('id', w.agency).maybeSingle();
  const req = { at: new Date().toISOString(), name: w.me.name || w.me.email, email: w.me.email, notes: String(notes || '').trim().slice(0, 2000) };
  const { error } = await s.upload(path, new Blob([JSON.stringify(req)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' });
  if (error) return NextResponse.json({ error: 'Could not send the request. Try again.' }, { status: 502 });
  const why = await sendMail('hello@carboncommon.com.au', `Appraisal document request: ${ag?.name || 'an agency'}`, [
    `${req.name} (${req.email}) at ${ag?.name || 'their agency'} would like us to make them an appraisal document.`, '',
    req.notes ? `What they said:\n${req.notes}` : 'They didn’t add any notes.', '',
    'Upload the finished document from the team view of their Appraisal document page in the portal, and it lands in their portal straight away:',
    'https://portal.carboncommon.com.au/#appraisal',
  ].join('\n'), req.email).catch((e) => String(e));
  if (why) console.error('appraisal request email not sent:', why);
  return NextResponse.json({ ok: true, request: req });
}
