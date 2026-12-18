import { type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { getPage, jobFromPage, agencyOf } from '@/lib/notion';
import { metaReady, campaignIdOf, campaignStats, campaignRange, readSnap } from '@/lib/meta';
import { coverFirst, folderIdOf, mediaFor } from '@/lib/media';
import { googleAccessToken } from '@/lib/google';
import { buildReport } from '@/lib/report';

export const maxDuration = 60;
const TARGET: Record<string, number> = { Launch: 30000, Growth: 100000, Max: 250000 };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dm = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return { y, m: MON[m - 1], d }; };
function range(a: string, b: string) {
  const A = dm(a), B = dm(b);
  if (a === b) return `${A.d} ${A.m} ${A.y}`;
  return A.m === B.m && A.y === B.y ? `${A.d} – ${B.d} ${B.m} ${B.y}` : `${A.d} ${A.m} – ${B.d} ${B.m} ${B.y}`;
}

async function coverPhoto(drive: string, cover = ''): Promise<Uint8Array | null> {
  try {
    const folder = folderIdOf(drive); if (!folder) return null;
    const { media } = await mediaFor(folder);
    const ph = coverFirst(media.photos, cover)[0]; const f = ph && (ph.hi || ph.lo || ph.id); if (!f) return null;
    const token = await googleAccessToken(); if (!token) return null;
    const auth = { Authorization: `Bearer ${token}` };
    const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${f}?fields=thumbnailLink&supportsAllDrives=true`, { headers: auth }).then((r) => r.json());
    if (!meta.thumbnailLink) return null;
    const r = await fetch(String(meta.thumbnailLink).replace(/=s\d+$/, '=s1600'), { headers: auth });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('jpeg')) return null;
    return new Uint8Array(await r.arrayBuffer());
  } catch { return null; }
}

// GET /api/report?job=<id>&week=<1..n | all>  →  the vendor report PDF for that week (or the whole campaign)
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return new Response('Sign in again.', { status: 401 });
  const q = request.nextUrl.searchParams, jobId = q.get('job') || '', wk = q.get('week') || 'all';
  if (!/^[0-9a-f-]{32,36}$/i.test(jobId)) return new Response('Not found', { status: 404 });
  const page = await getPage(jobId).catch(() => null);
  if (!page || (me.role !== 'team' && agencyOf(page) !== me.agency?.notion)) return new Response('Not found', { status: 404 });
  const j = jobFromPage(page), id = campaignIdOf(j.meta);
  if (!metaReady() || !id) return new Response('This listing has no campaign linked yet.', { status: 404 });
  const snap = readSnap(j.adsSnap), st = (await campaignStats(id)) || (snap && snap.campaign === id ? snap : null);
  if (!st || !st.daily.length) return new Response('The campaign numbers could not load just now. Try again in a minute.', { status: 503 });

  const days = [...st.daily].sort((a, b) => a.d.localeCompare(b.d)), first = days[0].d, last = days[days.length - 1].d;
  const weeks = Math.ceil(days.length / 7);
  const ended = j.stage === 'Sold' || (!!st.end && st.end < new Date().toISOString().slice(0, 10)) || !['ACTIVE', 'IN_PROCESS', 'WITH_ISSUES'].includes(st.status);
  let label: string, slice = days, period, toDate = null;
  if (wk === 'all') {
    label = ended ? 'Whole campaign' : 'Campaign so far';
    period = { impr: st.impr, reach: st.reach, clicks: st.clicks, enq: st.enq };
  } else {
    const w = Math.min(Math.max(1, parseInt(wk, 10) || 1), weeks);
    slice = days.slice((w - 1) * 7, w * 7);
    label = `Week ${w}${w === weeks && !ended && slice.length < 7 ? ' (so far)' : ''}`;
    const since = slice[0].d, until = slice[slice.length - 1].d;
    // if Meta can't answer, add up the saved days (reach scaled so it never exceeds the campaign's true total)
    const k = st.reach / Math.max(1, days.reduce((t, r) => t + r.reach, 0));
    const sum = (a: typeof days) => ({ impr: a.reduce((t, r) => t + r.impr, 0), reach: Math.round(a.reduce((t, r) => t + r.reach, 0) * k), clicks: a.reduce((t, r) => t + r.clicks, 0), enq: 0 });
    [period, toDate] = await Promise.all([
      campaignRange(id, since, until).catch(() => sum(slice)),
      until === last ? Promise.resolve({ impr: st.impr, reach: st.reach, clicks: st.clicks, enq: st.enq }) : campaignRange(id, first, until).catch(() => sum(days.slice(0, days.indexOf(slice[slice.length - 1]) + 1))),
    ]);
  }
  const pdf = await buildReport({
    addr: j.addr, sub: j.sub, agent: j.agent, agency: j.agency,
    tier: { name: j.camp || 'Listing', target: TARGET[j.camp] || 0 },
    label, range: range(slice[0].d, slice[slice.length - 1].d),
    period, toDate, days: slice.map((x) => ({ d: x.d, impr: x.impr })),
    trend: days.slice(0, days.indexOf(slice[slice.length - 1]) + 1).map((x) => ({ d: x.d, impr: x.impr })),
    photo: await coverPhoto(j.drive, j.cover), ended,
  });
  const name = `Vendor report - ${j.addr} - ${label.replace(/[()]/g, '')}.pdf`.replace(/[^\w .,-]/g, '');
  return new Response(Buffer.from(pdf), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${name}"`,
    'Cache-Control': 'private, no-store',
  } });
}
