import 'server-only';
import { googleAccessToken } from './google';
import { getPage, jobFromPage, agencyOf, deliverablesOf } from './notion';
import type { Me } from './session';

/* Delivered media comes straight from the job's Drive folder.
   2026-2027 › <agency> › <address> › 1 Photos & drone/{High Res, Low Res}, 2 Floor plan, 3 Video, 4 Social suite, 5 Ads.
   Older jobs (Photos/High Res etc.) are read the same way: the folder names decide what each file is. */
export type MFile = { id: string; name: string; mime: string; size: number };
export type MSet = 'photos' | 'plan' | 'video' | 'social' | 'ads' | 'other';
export type Media = {
  folder: string;
  photos: { id: string; name: string; hi?: string; lo?: string }[];
  plan: MFile[]; video: MFile[]; social: MFile[]; ads: MFile[];
  hiCount: number; loCount: number;
};
type Walked = { file: MFile; path: string[] };

const FOLDER = 'application/vnd.google-apps.folder';
export const folderIdOf = (url: string) => (/\/folders\/([\w-]{10,})/.exec(url || '') || [])[1] || '';

async function g(url: string, token: string) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!r.ok) throw new Error(`Drive ${r.status}`);
  return r.json();
}
async function walk(folder: string, token: string, path: string[] = [], depth = 0, out: Walked[] = []): Promise<Walked[]> {
  let page = '';
  do {
    const q = new URLSearchParams({ q: `'${folder}' in parents and trashed=false`, fields: 'nextPageToken,files(id,name,mimeType,size)', pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', orderBy: 'name_natural' });
    if (page) q.set('pageToken', page);
    const r = await g(`https://www.googleapis.com/drive/v3/files?${q}`, token);
    const subs: Promise<unknown>[] = [];
    for (const f of r.files || []) {
      if (f.mimeType === FOLDER) { if (depth < 3) subs.push(walk(f.id, token, [...path, f.name], depth + 1, out)); }
      else if (!f.mimeType.startsWith('application/vnd.google-apps')) out.push({ file: { id: f.id, name: f.name, mime: f.mimeType, size: +f.size || 0 }, path });
    }
    await Promise.all(subs);
    page = r.nextPageToken || '';
  } while (page);
  return out;
}
const setOf = (path: string[]): MSet => {
  const p = path.join('/').toLowerCase();
  if (/raw/.test(p)) return 'other';
  if (/photo|drone|dusk/.test(p)) return 'photos';
  if (/plan/.test(p)) return 'plan';
  if (/video|film/.test(p)) return 'video';
  if (/social/.test(p)) return 'social';
  if (/\bads?\b/.test(p)) return 'ads';
  return 'other';
};
const stem = (n: string) => n.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[\s_-]*(low|lr|web|hi|hr|high)[\s_-]*(res)?$/, '');

const cache = new Map<string, { at: number; media: Media; ids: Set<string> }>();
export async function mediaFor(folder: string): Promise<{ media: Media; ids: Set<string> }> {
  const hit = cache.get(folder);
  if (hit && Date.now() - hit.at < 60_000) return hit;
  const token = await googleAccessToken();
  if (!token) throw new Error('Google is not connected');
  const all = await walk(folder, token);
  const by: Record<MSet, Walked[]> = { photos: [], plan: [], video: [], social: [], ads: [], other: [] };
  all.forEach((w) => by[setOf(w.path)].push(w));
  const imgs = by.photos.filter((w) => w.file.mime.startsWith('image/'));
  const isLo = (w: Walked) => /low|web/i.test(w.path.join('/'));
  const his = imgs.filter((w) => !isLo(w)), los = imgs.filter(isLo);
  const pairs = new Map<string, { id: string; name: string; hi?: string; lo?: string }>();
  for (const w of his) pairs.set(stem(w.file.name), { id: w.file.id, name: w.file.name, hi: w.file.id });
  for (const w of los) { const k = stem(w.file.name), p = pairs.get(k); if (p) { p.lo = w.file.id; p.id = w.file.id; } else pairs.set(k, { id: w.file.id, name: w.file.name, lo: w.file.id }); }
  const photos = [...pairs.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const media: Media = {
    folder, photos, hiCount: his.length, loCount: los.length,
    plan: by.plan.map((w) => w.file), video: by.video.map((w) => w.file), social: by.social.map((w) => w.file), ads: by.ads.map((w) => w.file),
  };
  const out = { at: Date.now(), media, ids: new Set(all.map((w) => w.file.id)) };
  cache.set(folder, out);
  return out;
}
export const filesOfSet = async (folder: string, set: string) => {
  const token = await googleAccessToken();
  if (!token) throw new Error('Google is not connected');
  const all = await walk(folder, token);
  const imgs = all.filter((w) => setOf(w.path) === 'photos');
  if (set === 'hi') return imgs.filter((w) => !/low|web/i.test(w.path.join('/'))).map((w) => w.file);
  if (set === 'lo') return imgs.filter((w) => /low|web/i.test(w.path.join('/'))).map((w) => w.file);
  return all.filter((w) => setOf(w.path) === set).map((w) => w.file);
};

/** The job's Drive folder, if this person may see it. */
export async function folderForJob(me: Me, jobId: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(jobId)) return null;
  const page = await getPage(jobId);
  if (me.role !== 'team' && agencyOf(page) !== me.agency?.notion) return null;
  const j = jobFromPage(page);
  return { folder: folderIdOf(j.drive), title: `${j.addr}, ${j.sub}`, cover: j.cover };
}

/** What an agent may see: only the sets whose deliverable is on their dashboard. null = everything (the team, or an old job with no deliverables). */
export async function setsFor(me: Me, jobId: string): Promise<Set<MSet> | null> {
  if (me.role === 'team') return null;
  const items = await deliverablesOf(jobId);
  if (!items.length) return null;
  const OF: Record<string, MSet> = { 'Photos & drone': 'photos', Photos: 'photos', Drone: 'photos', 'Floor plan': 'plan', Video: 'video', 'Auction video': 'video', 'Social suite': 'social', 'Agent photos': 'social', Ads: 'ads' };
  return new Set(items.filter((d) => ['With agent', 'Fix needed', 'Done'].includes(d.status)).map((d) => OF[d.type]).filter(Boolean));
}

/** Photos with the team's chosen cover photo (by file name) moved to the front. */
export function coverFirst<T extends { name: string }>(photos: T[], cover?: string): T[] {
  if (!cover) return photos;
  const k = photos.findIndex((p) => p.name === cover);
  return k > 0 ? [photos[k], ...photos.slice(0, k), ...photos.slice(k + 1)] : photos;
}
