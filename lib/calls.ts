import 'server-only';
import { supabaseAdmin } from './supabase/admin';
import { PROSPECT_SEED } from './prospects-seed';
import { CALL_SCRIPT } from './call-script';

// The agency call list ("Prospecting" on the growth board). It lives in Supabase; the old Google Sheet is no longer read.
export const STAGES = ['Not started', 'Called - no answer', 'Left message', 'Spoke to agent', 'Presentation booked', 'Presentation held', 'Trial shoot', 'Client', 'Not interested'] as const;
export const SOURCES = ['Cold call', 'Meta lead form', 'Brochure drop', 'Referral', 'Promo video'] as const;
const FIRST_DAY = '2027-01-19';

export type Prospect = {
  id: string; list: 'Residential' | 'Commercial'; week: number; area: string; priority: number; agency: string; suburb: string; phone: string;
  contact: string; contact_info: string; listing: string; stage: string; brochure: boolean; attempts: number;
  last_contact: string | null; next_follow_up: string | null; lead_source: string; notes: string; relationship: string; region: string; zone: number | null;
  address: string; km: number | null; stats: Record<string, number>; website: string; profile: string; archived: boolean; updated_by: string; updated_at: string;
};
type Setting = { key: string; value: string; updated_at: string };

const missing = (e: { code?: string; message?: string } | null) => !!e && (e.code === 'PGRST205' || e.code === '42P01' || /schema cache|does not exist/i.test(e.message || ''));
const BLANK = { contact: '', contact_info: '', listing: '', stage: 'Not started', brochure: false, attempts: 0, last_contact: null, next_follow_up: null, lead_source: '', notes: '', archived: false, updated_by: '', updated_at: '' };

/** Everything, or only what changed since a time. ready = false until the database step (0004_prospects.sql) has been run: the list still shows, read only. */
export async function readProspects(since?: string | null): Promise<{ ready: boolean; rows: Prospect[]; settings: Setting[]; now: string }> {
  const db = supabaseAdmin(), now = new Date().toISOString();
  const get = () => { let q = db.from('prospects').select('*').order('id'); if (since) q = q.gt('updated_at', since); return q; };
  let { data, error } = await get();
  if (missing(error)) return { ready: false, rows: PROSPECT_SEED.map((r) => ({ ...BLANK, ...r })) as unknown as Prospect[], settings: [], now };
  if (error) throw new Error(error.message);
  if (!since && !data?.length) {   // first time: fill in the 300 agencies. Two people opening it at once is fine, repeats are ignored.
    const { error: e } = await db.from('prospects').upsert(PROSPECT_SEED, { onConflict: 'id', ignoreDuplicates: true });
    if (e) throw new Error(e.message);
    ({ data, error } = await get()); if (error) throw new Error(error.message);
  }
  let s = db.from('prospect_settings').select('key, value, updated_at'); if (since) s = s.gt('updated_at', since);
  const { data: set, error: se } = await s; if (se) throw new Error(se.message);
  const rows = (data || []) as Prospect[];
  return { ready: true, rows: since ? rows : rows.filter((r) => !r.archived), settings: (set || []) as Setting[], now };
}

export const defaults = { firstDay: FIRST_DAY, script: CALL_SCRIPT };

const day = (v: unknown) => v === null || v === '' ? null : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined;
const TEXT: Record<string, number> = { agency: 160, suburb: 80, area: 80, phone: 60, contact: 120, contact_info: 200, listing: 200, notes: 6000, address: 240, website: 300 };
/** Only known fields with sensible values get through. Returns null if anything is wrong. */
export function cleanPatch(p: Record<string, unknown>): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k in TEXT) { if (typeof v !== 'string' || (k === 'agency' && !v.trim())) return null; out[k] = v.slice(0, TEXT[k]); }
    else if (k === 'stage') { if (!(STAGES as readonly unknown[]).includes(v)) return null; out[k] = v; }
    else if (k === 'lead_source') { if (v !== '' && !(SOURCES as readonly unknown[]).includes(v)) return null; out[k] = v; }
    else if (k === 'list') { if (v !== 'Residential' && v !== 'Commercial') return null; out[k] = v; }
    else if (k === 'brochure' || k === 'archived') { if (typeof v !== 'boolean') return null; out[k] = v; }
    else if (k === 'week') { if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 26) return null; out[k] = v; }
    else if (k === 'attempts') { if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 999) return null; out[k] = v; }
    else if (k === 'last_contact' || k === 'next_follow_up') { const d = day(v); if (d === undefined) return null; out[k] = d; }
    else return null;
  }
  return Object.keys(out).length ? out : null;
}

export type CallData = { firstDay: string; weeks: { week: number; list: string; area: string; calls: number }[]; rows: { week: number; list: string; priority: number; agency: string; suburb: string; phone: string; stage: string; followUp: string | null }[] };
/** The short version for the growth board's Prospecting panel and map. */
export async function callList(): Promise<CallData> {
  const { rows, settings } = await readProspects();
  const weeks: CallData['weeks'] = [];
  for (let w = 1; w <= 26; w++) {
    const r = rows.filter((x) => x.week === w); if (!r.length) continue;
    weeks.push({ week: w, list: r[0].list, area: [...new Set(r.map((x) => x.area).filter(Boolean))].join(' / '), calls: r.length });
  }
  return {
    firstDay: settings.find((s) => s.key === 'first_day')?.value || FIRST_DAY, weeks,
    rows: rows.map((r) => ({ week: r.week, list: r.list, priority: r.priority, agency: r.agency, suburb: r.suburb, phone: r.phone, stage: r.stage, followUp: r.next_follow_up })),
  };
}
