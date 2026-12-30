import 'server-only';

// Notion: the Portal Project Tracker (Jobs + Deliverables). The old Project Tracker is never touched.
// The integration "Carbon Common Portal" is connected to that page only; its secret is NOTION_TOKEN.
export const JOBS_DB = '43630dcc-d43e-8180-88d4-dc446daac874';
export const DELIVERABLES_DB = '43630dcc-d43e-81c4-97be-eecc44a1f7de';
const VERSION = '2022-06-28';

export const notionReady = () => Boolean(process.env.NOTION_TOKEN);

async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch('https://api.notion.com/v1/' + path, {
    method: init.method || 'GET',
    headers: {
      Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
      'Notion-Version': VERSION,
      'Content-Type': 'application/json',
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Notion ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json() as Promise<T>;
}

type Prop = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Page = { id: string; properties: Record<string, Prop> };

export async function queryAll(db: string, filter?: unknown): Promise<Page[]> {
  const out: Page[] = [];
  let cursor: string | undefined;
  do {
    const r = await api<{ results: Page[]; has_more: boolean; next_cursor: string | null }>(`databases/${db}/query`, {
      method: 'POST',
      body: { page_size: 100, ...(filter ? { filter } : {}), ...(cursor ? { start_cursor: cursor } : {}) },
    });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor || undefined : undefined;
  } while (cursor);
  return out;
}

export const text = (p?: Prop) => (p?.title || p?.rich_text || []).map((t: { plain_text: string }) => t.plain_text).join('').trim();
const sel = (p?: Prop) => p?.select?.name || p?.status?.name || '';
const multi = (p?: Prop) => (p?.multi_select || []).map((o: { name: string }) => o.name) as string[];
const date = (p?: Prop) => (p?.date ? { start: p.date.start as string, end: (p.date.end as string) || null } : null);
const num = (p?: Prop) => (typeof p?.number === 'number' ? (p.number as number) : null);
const rel = (p?: Prop) => (p?.relation || []).map((r: { id: string }) => r.id) as string[];

export type Deliverable = {
  id: string; job: string | null; name: string; type: string; status: string;
  due: string | null; files: string; feedback: string; sent: string | null;
  on?: boolean;             // On dashboard: ticked by the team, the agent can see it
  emailed?: string | null;  // when the agent was told about it (Notify)
};
export type Job = {
  id: string; addr: string; sub: string; agency: string; agent: string;
  pkg: string; addons: string[]; camp: string; stage: string; rooms: number | null;
  shoot: { start: string; end: string | null } | null; dusk: string | null; auction: string | null;
  adsStart: string | null; access: string; drive: string; lat: number | null; lng: number | null;
  meta: string; invoice: number | null; invStatus: string; invDate: string | null; invNo: string; cover: string; soldPrice: number | null; priceShown: string; agentEmail?: string; ads?: (import('./meta').AdStats & { at?: string; stale?: boolean; err?: string }) | null; adsSnap: string;
  items: Deliverable[];
};

function toJob(p: Page): Job {
  const P = p.properties, sub = text(P['Suburb']);
  let addr = text(P['Address']);
  if (sub && addr.toLowerCase().endsWith(', ' + sub.toLowerCase())) addr = addr.slice(0, -(sub.length + 2));
  return {
    id: p.id, addr, sub, agency: text(P['Agency']), agent: text(P['Agent']),
    pkg: sel(P['Package']), addons: multi(P['Add-ons']), camp: sel(P['Ad campaign']), stage: sel(P['Stage']) || 'Booked',
    rooms: num(P['Staging rooms']), shoot: date(P['Shoot']), dusk: date(P['Dusk visit'])?.start || null,
    auction: date(P['Auction date'])?.start || null, adsStart: date(P['Ads start'])?.start || null,
    access: text(P['Access notes']), drive: P['Drive folder']?.url || '', meta: P['Meta campaign']?.url || text(P['Meta campaign']), invoice: num(P['Invoice total']), invStatus: sel(P['Invoice']), invDate: date(P['Invoice date'])?.start || null, invNo: text(P['Xero invoice no.']), cover: text(P['Cover photo']), soldPrice: num(P['Sold price']), priceShown: sel(P['Price on reel']), adsSnap: text(P['Ads snapshot']), agentEmail: P['Agent email']?.email || '', lat: num(P['Lat']), lng: num(P['Lng']), items: [],
  };
}
function toDeliverable(p: Page): Deliverable {
  const P = p.properties;
  return {
    id: p.id, job: rel(P['Job'])[0] || null, name: text(P['Deliverable']), type: sel(P['Type']), status: sel(P['Status']) || 'To do',
    due: date(P['Due'])?.start || null, files: P['Files']?.url || '', feedback: text(P['Agent feedback']), sent: date(P['Sent for review'])?.start || null,
    on: P['On dashboard']?.checkbox === true, emailed: date(P['Review email'])?.start || null,
  };
}

const sydDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
/** What to write when a deliverable goes on the agent's dashboard. An iGUIDE is only a link, so there is nothing to approve: it's done. */
export function sendProps(d: Pick<Deliverable, 'type' | 'files'>) {
  const guide = d.type === 'iGUIDE';
  return { 'On dashboard': { checkbox: true }, Status: { status: { name: guide ? 'Done' : 'With agent' } }, 'Sent for review': { date: { start: sydDay() } },
    'Review email': { date: null }, 'Agent feedback': { rich_text: [] }, ...(guide ? { 'Approved on': { date: { start: sydDay() } } } : {}) };
}
/** Ticked in Notion but not sent yet. An iGUIDE waits until its link is pasted in. */
export const needsSending = (d: Deliverable) => !!d.on && ['To do', 'Editing', 'Fix needed'].includes(d.status) && !(d.type === 'iGUIDE' && !d.files);
/** On the agent's dashboard, but they haven't been told. This is what Notify covers. */
export const notTold = (d: Deliverable) => !d.emailed && (d.status === 'With agent' || (d.type === 'iGUIDE' && d.status === 'Done' && !!d.on));
/** Sends everything ticked in Notion. Changes the items in place. */
export async function sendTicked(items: Deliverable[]) {
  await Promise.all(items.filter(needsSending).map(async (d) => {
    try { await patchPage(d.id, sendProps(d)); } catch (e) { console.error('send ticked failed', d.id, e); return; }
    d.status = d.type === 'iGUIDE' ? 'Done' : 'With agent'; d.sent = sydDay(); d.emailed = null; d.feedback = '';
  }));
}

/** Where a job should sit on the board, from its deliverables. Work that has started means the shoot has happened. */
export function stageFor(job: Job): string {
  if (['Sold', 'Cancelled'].includes(job.stage) || !job.items.length) return job.stage;
  if (job.stage === 'Booked' && !job.items.some((d) => ['With agent', 'Done', 'Fix needed'].includes(d.status))) return job.stage;
  if (job.items.some((d) => d.status === 'With agent')) return 'With agent';
  if (job.items.every((d) => d.status === 'Done')) return 'Delivered';
  if (job.items.some((d) => d.status !== 'To do')) return 'Editing';
  return job.stage;
}

async function geocode(q: string): Promise<{ lat: number; lng: number } | null> {
  const key = process.env.GOOGLE_MAPS_KEY;
  if (!key) return null;
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.location' },
    body: JSON.stringify({ textQuery: q, regionCode: 'au' }),
  });
  if (!r.ok) return null;
  const loc = (await r.json()).places?.[0]?.location;
  return loc ? { lat: loc.latitude, lng: loc.longitude } : null;
}

/** Jobs for this person: their agency's jobs, or every job for the Carbon Common team. Cancelled jobs are left out. */
export async function listJobs(agencyName: string | null, team: boolean): Promise<Job[]> {
  const notCancelled = { property: 'Stage', status: { does_not_equal: 'Cancelled' } };
  const filter = team || !agencyName ? notCancelled : { and: [notCancelled, { property: 'Agency', rich_text: { equals: agencyName } }] };
  if (!team && !agencyName) return [];
  const [jobPages, delPages] = await Promise.all([queryAll(JOBS_DB, filter), queryAll(DELIVERABLES_DB)]);
  const jobs = jobPages.map(toJob), byId = new Map(jobs.map((j) => [j.id, j]));
  for (const d of delPages.map(toDeliverable)) if (d.job && byId.has(d.job)) byId.get(d.job)!.items.push(d);

  await sendTicked(jobs.flatMap((j) => j.items));

  // Housekeeping, in the background of the request: pin new addresses on the map and keep the board's Stage in step.
  await Promise.all(jobs.map(async (j) => {
    const patch: Record<string, unknown> = {};
    if (j.lat == null && j.addr) {
      const g = await geocode(`${j.addr}, ${j.sub} NSW`).catch(() => null);
      if (g) { j.lat = g.lat; j.lng = g.lng; patch['Lat'] = { number: g.lat }; patch['Lng'] = { number: g.lng }; }
    }
    const s = stageFor(j);
    if (s !== j.stage) { j.stage = s; patch['Stage'] = { status: { name: s } }; }
    if (Object.keys(patch).length) await api(`pages/${j.id}`, { method: 'PATCH', body: { properties: patch } }).catch(() => null);
  }));
  // Who has been emailed, and at what address, is for the team only
  if (!team) jobs.forEach((j) => { delete j.agentEmail; j.items.forEach((d) => { delete d.on; delete d.emailed; if (!['With agent', 'Fix needed', 'Done'].includes(d.status)) d.files = ''; }); });
  return jobs;
}

export async function getPage(id: string) { return api<Page>(`pages/${id}`); }
export async function patchPage(id: string, properties: Record<string, unknown>) {
  return api(`pages/${id}`, { method: 'PATCH', body: { properties } });
}
export const jobOf = (p: Page) => rel(p.properties['Job'])[0] || null;
export const agencyOf = (p: Page) => text(p.properties['Agency']);
export const statusOf = (p: Page) => sel(p.properties['Status']);

/* ---------- Creating and updating jobs from the portal (booking) ---------- */
const rt = (s: string) => ({ rich_text: s ? [{ text: { content: s.slice(0, 1900) } }] : [] });
export async function createPage(db: string, properties: Record<string, unknown>) {
  return api<{ id: string; url: string }>('pages', { method: 'POST', body: { parent: { database_id: db }, properties } });
}
export async function deliverablesOf(jobId: string) {
  const pages = await queryAll(DELIVERABLES_DB, { property: 'Job', relation: { contains: jobId } });
  return pages.map(toDeliverable);
}
export async function trashPage(id: string) { return api(`pages/${id}`, { method: 'PATCH', body: { archived: true } }); }
export const longText = (s: string) => ({ rich_text: (s.match(/[\s\S]{1,1900}/g) || []).slice(0, 90).map((c) => ({ text: { content: c } })) });
export const N = {
  title: (s: string) => ({ title: [{ text: { content: s.slice(0, 1900) } }] }),
  text: rt,
  select: (s: string | null) => ({ select: s ? { name: s } : null }),
  multi: (a: string[]) => ({ multi_select: a.map((name) => ({ name })) }),
  status: (s: string) => ({ status: { name: s } }),
  date: (start: string | null, end?: string | null) => ({ date: start ? { start, ...(end ? { end } : {}) } : null }),
  num: (n: number | null) => ({ number: n }),
  url: (u: string | null) => ({ url: u || null }),
  phone: (p: string) => ({ phone_number: p || null }),
  email: (e: string) => ({ email: e || null }),
  rel: (ids: string[]) => ({ relation: ids.map((id) => ({ id })) }),
};
export { toJob as jobFromPage, toDeliverable as deliverableFromPage };

/* ---------- Shoot-morning texts ---------- */
export type ShootToday = { id: string; addr: string; sub: string; agent: string; phone: string; start: string; access: string; texted: string | null };
export async function jobsShootingOn(isoDate: string): Promise<ShootToday[]> {
  const next = new Date(isoDate + 'T12:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
  const pages = await queryAll(JOBS_DB, { and: [
    { property: 'Shoot', date: { on_or_after: isoDate } },
    { property: 'Shoot', date: { before: next.toISOString().slice(0, 10) } },
    { property: 'Stage', status: { does_not_equal: 'Cancelled' } },
  ] });
  return pages.map((p) => {
    const P = p.properties, title = text(P['Address']);
    return { id: p.id, addr: title.split(',')[0].trim(), sub: text(P['Suburb']), agent: text(P['Agent']), phone: P['Agent phone']?.phone_number || '',
      start: P['Shoot']?.date?.start || '', access: text(P['Access notes']), texted: P['Morning text']?.date?.start || null };
  });
}

/** Every job, cancelled ones included, for the team's Listings page. */
export type TeamJob = Job & { agentEmail: string; agentPhone: string; url: string; created: string };
export async function allJobs(): Promise<TeamJob[]> {
  const pages = await queryAll(JOBS_DB);
  return pages.map((p) => ({
    ...toJob(p),
    agentEmail: p.properties['Agent email']?.email || '', agentPhone: p.properties['Agent phone']?.phone_number || '',
    url: (p as unknown as { url?: string }).url || `https://www.notion.so/${p.id.replace(/-/g, '')}`,
    created: (p as unknown as { created_time?: string }).created_time || '',
  }));
}

/** Every job (cancelled ones too) and every deliverable, read only, for the office growth board. */
export async function boardData(): Promise<{ jobs: Job[]; deliverables: Deliverable[] }> {
  const [jobPages, delPages] = await Promise.all([queryAll(JOBS_DB), queryAll(DELIVERABLES_DB)]);
  return { jobs: jobPages.map(toJob), deliverables: delPages.map(toDeliverable) };
}
