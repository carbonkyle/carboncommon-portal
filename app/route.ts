import { NextResponse, type NextRequest } from 'next/server';
import { DASHBOARD_HTML } from '@/lib/dashboard-html';
import { getMe } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { clientPrices } from '@/lib/prices';
import { notionReady, listJobs, type Job } from '@/lib/notion';
import { metaReady, campaignIdOf, campaignStats } from '@/lib/meta';

export const dynamic = 'force-dynamic';

// The dashboard. The browser gets this person's name and their resolved prices, never their zone.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.redirect(new URL('/signin?error=access', request.nextUrl.origin));
  const zone = me.agency?.zone ?? 0;
  // The team books on behalf of an agency, so they get the list of agencies (names only, never zones).
  // The team books on behalf of an agency and its agents, so they get the agencies with their agents (names and contact only, never zones or prices).
  let agencies: { id: string; name: string; prices: Record<string, number>; people: { name: string; phone: string; email: string }[] }[] | undefined;
  if (me.role === 'team') {
    const db = supabaseAdmin();
    const [{ data: ag }, { data: pp }] = await Promise.all([
      db.from('agencies').select('id, name, zone, rates').order('name'),
      db.from('profiles').select('full_name, phone, email, agency_id').not('agency_id', 'is', null).order('full_name'),
    ]);
    agencies = (ag || []).map((a) => ({ id: a.id, name: a.name, prices: clientPrices(a.zone ?? 0, a.rates), people: (pp || []).filter((p) => p.agency_id === a.id).map((p) => ({ name: p.full_name || p.email, phone: p.phone || '', email: p.email })) }));
  }
  const payload = {
    agencies,
    name: me.name, email: me.email, phone: me.phone, role: me.role,
    agency: me.agency ? { name: me.agency.name } : null,
    prices: clientPrices(zone, me.agency?.rates),
  };
  // Real listings from the Portal Project Tracker in Notion. If Notion can't be reached the page says so rather than showing samples.
  let jobs: Job[] | null = null, jobsError = false;
  if (notionReady()) {
    try { jobs = await listJobs(me.agency?.name ?? null, me.role === 'team'); }
    catch (e) { console.error('notion listJobs failed', e); jobsError = true; jobs = []; }
  }
  // Live Meta numbers for jobs that have a campaign linked in Notion (cached 15 min; a slow Meta never blocks the page for long).
  if (jobs && metaReady()) {
    await Promise.all(jobs.map(async (j) => {
      const id = campaignIdOf(j.meta);
      if (id) j.ads = await campaignStats(id);
    }));
  }
  const safe = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
  const html = DASHBOARD_HTML.replace('<head>', `<head>\n<script>window.__ME=${safe(payload)};window.__JOBS=${safe(jobs)};window.__JOBS_ERR=${jobsError};</script>`);
  return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
