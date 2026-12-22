import { NextResponse, type NextRequest } from 'next/server';
import { DASHBOARD_HTML } from '@/lib/dashboard-html';
import { getMe } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { clientPrices, ratesFor } from '@/lib/prices';
import { notionReady, listJobs, patchPage, longText, type Job } from '@/lib/notion';
import { metaReady, campaignIdOf, campaignStats, readSnap, snapText, lastError } from '@/lib/meta';

export const dynamic = 'force-dynamic';

// The dashboard. The browser gets this person's name and their resolved prices, never their zone.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.redirect(new URL('/signin?error=access', request.nextUrl.origin));
  const zone = me.agency?.zone ?? 0;
  // The team books on behalf of an agency, so they get the list of agencies (names only, never zones).
  // The team books on behalf of an agency and its agents, so they get the agencies with their agents (names and contact only, never zones or prices).
  let agencies: { id: string; name: string; prices: Record<string, number>; people: { name: string; phone: string; email: string; prices?: Record<string, number> }[] }[] | undefined;
  if (me.role === 'team') {
    const db = supabaseAdmin();
    const [{ data: ag }, { data: pp }] = await Promise.all([
      db.from('agencies').select('*').order('name'),
      db.from('profiles').select('full_name, phone, email, agency_id').not('agency_id', 'is', null).order('full_name'),
    ]);
    agencies = (ag || []).map((a) => {
      const det = (a.details || {}) as { agentRates?: Record<string, Record<string, number>>; pending?: { full_name: string; email: string; phone?: string }[] };
      const ar = det.agentRates || {};
      // invited people, plus anyone added but not invited yet (so the team can book for them now)
      const invited = (pp || []).filter((p) => p.agency_id === a.id), seen = new Set(invited.map((p) => String(p.email || '').toLowerCase()));
      const waiting = (det.pending || []).filter((p) => !seen.has(p.email.toLowerCase())).map((p) => ({ full_name: p.full_name, phone: p.phone || '', email: p.email, agency_id: a.id }));
      return { id: a.id, name: a.name, prices: clientPrices(a.zone ?? 0, a.rates), people: [...invited, ...waiting].sort((x, y) => String(x.full_name || x.email).localeCompare(String(y.full_name || y.email))).map((p) => {
        const own = ar[String(p.email || '').toLowerCase()];
        return { name: p.full_name || p.email, phone: p.phone || '', email: p.email, ...(own && Object.keys(own).length ? { prices: clientPrices(a.zone ?? 0, ratesFor(a.rates, ar, p.email)) } : {}) };
      }) };
    });
  }
  const payload = {
    agencies,
    name: me.name, email: me.email, phone: me.phone, role: me.role,
    agency: me.agency ? { name: me.agency.name } : null,
    prices: clientPrices(zone, ratesFor(me.agency?.rates, me.agency?.agentRates, me.email)),   // with this agent's own prices, if they have any
  };
  // Real listings from the Portal Project Tracker in Notion. If Notion can't be reached the page says so rather than showing samples.
  let jobs: Job[] | null = null, jobsError = false;
  if (notionReady()) {
    try { jobs = await listJobs(me.agency?.notion ?? null, me.role === 'team'); }
    catch (e) { console.error('notion listJobs failed', e); jobsError = true; jobs = []; }
  }
  // Live Meta numbers for jobs with a campaign linked in Notion (cached 15 min). If Meta doesn't answer, the last good
  // numbers saved on the job in Notion are shown instead, so a listing's ads never disappear.
  if (jobs && metaReady()) {
    await Promise.all(jobs.map(async (j) => {
      const id = campaignIdOf(j.meta);
      if (!id) return;
      const snap = readSnap(j.adsSnap), live = await campaignStats(id);
      if (live) {
        j.ads = live;
        const old = snap && snap.campaign === id ? Date.parse(snap.at) : 0;
        if (Date.now() - old > 30 * 60e3) await patchPage(j.id, { 'Ads snapshot': longText(snapText(live)) }).catch((e) => console.error('ads snapshot save failed', e));
      } else if (snap && snap.campaign === id) {
        j.ads = { ...snap, stale: true, err: me.role === 'team' ? lastError(id) : undefined };
      }
    }));
  }
  const safe = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
  const html = DASHBOARD_HTML.replace('<head>', `<head>\n<script>window.__ME=${safe(payload)};window.__JOBS=${safe(jobs)};window.__JOBS_ERR=${jobsError};</script>`);
  return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
