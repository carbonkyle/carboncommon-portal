// Meta (Facebook/Instagram) campaign numbers, read with the Portal system user's token (META_TOKEN).
// The portal only reads results; campaigns are built and run in Ads Manager.

const V = process.env.META_API_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${V}`;

export const metaReady = () => !!process.env.META_TOKEN;

export type AdStats = {
  campaign: string; name: string; status: string;
  start: string | null; end: string | null;       // YYYY-MM-DD
  impr: number; reach: number; clicks: number; enq: number;
  daily: { d: string; impr: number; reach: number; clicks: number }[];
};

/** The campaign id from whatever was pasted in Notion: an Ads Manager link or the bare number. */
export function campaignIdOf(s: string): string | null {
  if (!s) return null;
  const t = s.trim();
  if (/^\d{8,}$/.test(t)) return t;
  try {
    const u = new URL(t);
    for (const k of ['selected_campaign_ids', 'campaign_ids', 'campaign_id']) {
      const v = u.searchParams.get(k); const m = v && v.match(/\d{8,}/);
      if (m) return m[0];
    }
  } catch { /* not a URL */ }
  const m = t.match(/campaign[^\d]{0,40}(\d{8,})/i);
  return m ? m[1] : null;
}

async function get(path: string, params: Record<string, string>) {
  const q = new URLSearchParams({ ...params, access_token: process.env.META_TOKEN || '' });
  const r = await fetch(`${G}/${path}?${q}`, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message || `Meta ${r.status}`);
  return j;
}

const LEADS = ['lead', 'onsite_conversion.lead_grouped', 'leadgen_grouped'];
const leadsOf = (actions?: { action_type: string; value: string }[]) => {
  const a = (actions || []).find((x) => LEADS.includes(x.action_type));
  return a ? +a.value || 0 : 0;
};
const ymd = (s?: string) => (s ? s.slice(0, 10) : null);

const cache = new Map<string, { at: number; v: AdStats | null; err?: string }>();
const TTL = 15 * 60 * 1000, FAIL_TTL = 2 * 60 * 1000;   // a failed lookup is retried after a minute
export const lastError = (id: string) => cache.get(id)?.err || '';

/** One campaign's totals and impressions per day. Cached for 15 minutes; null if Meta can't be reached. */
export async function campaignStats(id: string): Promise<AdStats | null> {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < (hit.v ? TTL : FAIL_TTL)) return hit.v;
  let v: AdStats | null = null, err = '';
  try {
    // two calls: the campaign with its lifetime totals, and its days
    const [c, days] = await Promise.all([
      get(id, { fields: 'name,effective_status,start_time,stop_time,insights.date_preset(maximum){impressions,reach,inline_link_clicks,actions}' }),
      get(`${id}/insights`, { fields: 'impressions,reach,inline_link_clicks', date_preset: 'maximum', time_increment: '1', limit: '200' }),
    ]);
    const t = c.insights?.data?.[0] || {};
    v = {
      campaign: id, name: c.name || '', status: c.effective_status || '',
      start: ymd(c.start_time), end: ymd(c.stop_time),
      impr: +t.impressions || 0, reach: +t.reach || 0, clicks: +t.inline_link_clicks || 0, enq: leadsOf(t.actions),
      daily: (days.data || []).map((r: { date_start: string; impressions: string; reach?: string; inline_link_clicks?: string }) => ({ d: r.date_start, impr: +r.impressions || 0, reach: +(r.reach || 0), clicks: +(r.inline_link_clicks || 0) })),
    };
  } catch (e) {
    err = e instanceof Error ? e.message : String(e);
    console.error('meta campaignStats failed', id, err);
  }
  // a failed lookup keeps serving the last good numbers this server had
  if (!v && hit?.v) { cache.set(id, { at: Date.now(), v: hit.v, err }); return hit.v; }
  cache.set(id, { at: Date.now(), v, err });
  return v;
}

// The last good numbers are also saved on the job in Notion ("Ads snapshot"), so a Meta outage never empties a listing.
export type Snap = AdStats & { at: string };
export function readSnap(s: string): Snap | null {
  try { const j = JSON.parse(s); return j && typeof j.impr === 'number' && Array.isArray(j.daily) ? j : null; } catch { return null; }
}
export function snapText(v: AdStats): string {
  const slim = { ...v, daily: v.daily.map((r) => ({ d: r.d, impr: r.impr, reach: r.reach, clicks: r.clicks })), at: new Date().toISOString() };
  return JSON.stringify(slim);
}

/** Ad accounts and pages the token can reach, for the team's settings check. */
export async function metaCheck() {
  const [acts, pages] = await Promise.all([
    get('me/adaccounts', { fields: 'name,account_id,account_status', limit: '50' }),
    get('me/accounts', { fields: 'name', limit: '50' }).catch(() => ({ data: [] })),
  ]);
  return {
    accounts: (acts.data || []).map((a: { name: string; account_id: string }) => ({ name: a.name, id: a.account_id })),
    pages: (pages.data || []).map((p: { name: string }) => p.name),
  };
}

/** Totals for one stretch of days (YYYY-MM-DD, inclusive). Reach isn't additive across days, so it's asked for directly. */
export async function campaignRange(id: string, since: string, until: string) {
  const r = await get(`${id}/insights`, { fields: 'impressions,reach,inline_link_clicks,actions', time_range: JSON.stringify({ since, until }) });
  const t = r.data?.[0] || {};
  return { impr: +t.impressions || 0, reach: +t.reach || 0, clicks: +t.inline_link_clicks || 0, enq: leadsOf(t.actions) };
}
