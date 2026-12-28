import { NextResponse, type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getMe } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { cleanPatch, defaults, readProspects, SOURCES, STAGES, type Prospect } from '@/lib/calls';
import { listPrice } from '@/lib/prices';

export const dynamic = 'force-dynamic';

// The agency call list for Prospecting on the growth board. Carbon Common team only.
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'private, no-store' } });
const team = async () => { const me = await getMe(); return me?.role === 'team' ? me : null; };
const fail = (e: unknown) => { console.error('prospects failed', e); return json({ error: 'That did not save. Try again.' }, 500); };

export async function GET(req: NextRequest) {
  const me = await team(); if (!me) return json({ error: 'Team only' }, 403);
  const q = req.nextUrl.searchParams, history = q.get('history'), since = q.get('since');
  try {
    if (history) {
      const { data, error } = await supabaseAdmin().from('prospect_log').select('at, by_name, note').eq('prospect_id', history).order('at', { ascending: false }).limit(30);
      if (error) throw new Error(error.message);
      return json({ history: data });
    }
    if (since && Number.isNaN(Date.parse(since))) return json({ error: 'Bad time' }, 400);
    // look back a few seconds so nothing saved mid-check is missed
    const d = await readProspects(since ? new Date(Date.parse(since) - 5000).toISOString() : null);
    const set = (k: string) => d.settings.find((s) => s.key === k)?.value;
    return json({
      ready: d.ready, now: d.now, rows: d.rows,
      firstDay: set('first_day') ?? (since ? undefined : defaults.firstDay), script: set('script') ?? (since ? undefined : defaults.script),
      ...(since ? {} : { me: { name: me.name, phone: me.phone }, stages: STAGES, sources: SOURCES, from: [0, 1, 2].map((z) => listPrice('pm', z)) }),
    });
  } catch (e) { return fail(e); }
}

const LABEL: Record<string, string> = { agency: 'Agency name', suburb: 'Suburb', area: 'Call area', phone: 'Office phone', contact: 'Contact', contact_info: 'Contact details', listing: 'Listing to mention', address: 'Office address', website: 'Website', week: 'Week', list: 'List', lead_source: 'Lead source' };
const nice = (d: unknown) => new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${d}T00:00:00Z`));
function describe(p: Record<string, unknown>, old: Prospect): string {
  const out: string[] = [];
  if (p.stage === old.stage && 'attempts' in p) out.push(`${p.stage} again`);
  for (const [k, v] of Object.entries(p)) {
    if (v === (old as unknown as Record<string, unknown>)[k] || k === 'attempts' || k === 'last_contact') continue;
    if (k === 'stage') out.push(`${old.stage} → ${v}`);
    else if (k === 'brochure') out.push(v ? 'Brochure dropped' : 'Brochure not dropped');
    else if (k === 'next_follow_up') out.push(v ? `Follow up ${nice(v)}` : 'Follow-up cleared');
    else if (k === 'notes') out.push('Notes updated');
    else if (k === 'archived') out.push(v ? 'Removed from the list' : 'Put back on the list');
    else out.push(`${LABEL[k] || k}: ${v || 'cleared'}`);
  }
  return out.join(' · ');
}

export async function PATCH(req: NextRequest) {
  const me = await team(); if (!me) return json({ error: 'Team only' }, 403);
  const b = await req.json().catch(() => null) as { id?: unknown; patch?: Record<string, unknown> } | null;
  const patch = b?.patch && typeof b.patch === 'object' ? cleanPatch(b.patch) : null;
  if (typeof b?.id !== 'string' || !patch) return json({ error: 'Nothing valid to save.' }, 400);
  try {
    const db = supabaseAdmin();
    const { data: old, error: oe } = await db.from('prospects').select('*').eq('id', b.id).maybeSingle();
    if (oe) throw new Error(oe.message);
    if (!old) return json({ error: 'That agency is no longer on the list.' }, 404);
    const { data, error } = await db.from('prospects').update({ ...patch, updated_by: me.name, updated_at: new Date().toISOString() }).eq('id', b.id).select('*').single();
    if (error) throw new Error(error.message);
    const note = describe(patch, old as Prospect);
    if (note) { const { error: le } = await db.from('prospect_log').insert({ prospect_id: b.id, by_name: me.name, note }); if (le) console.error('prospect log failed', le.message); }
    return json({ row: data });
  } catch (e) { return fail(e); }
}

export async function POST(req: NextRequest) {
  const me = await team(); if (!me) return json({ error: 'Team only' }, 403);
  const b = await req.json().catch(() => null) as { row?: Record<string, unknown> } | null;
  const row = b?.row && typeof b.row === 'object' ? cleanPatch(b.row) : null;
  if (!row?.agency) return json({ error: 'Add the agency name first.' }, 400);
  try {
    const db = supabaseAdmin(), id = `A${randomUUID().slice(0, 8)}`;
    const { data, error } = await db.from('prospects').insert({ ...row, id, updated_by: me.name }).select('*').single();
    if (error) throw new Error(error.message);
    await db.from('prospect_log').insert({ prospect_id: id, by_name: me.name, note: `Added${row.lead_source ? ` · ${row.lead_source}` : ''}` });
    return json({ row: data });
  } catch (e) { return fail(e); }
}

/** The first call day and the script. */
export async function PUT(req: NextRequest) {
  const me = await team(); if (!me) return json({ error: 'Team only' }, 403);
  const b = await req.json().catch(() => null) as { key?: unknown; value?: unknown } | null;
  const ok = typeof b?.value === 'string' && ((b.key === 'first_day' && /^\d{4}-\d{2}-\d{2}$/.test(b.value) && !Number.isNaN(Date.parse(b.value))) || (b.key === 'script' && b.value.trim().length > 0 && b.value.length < 40000));
  if (!b || !ok) return json({ error: 'Nothing valid to save.' }, 400);
  try {
    const { error } = await supabaseAdmin().from('prospect_settings').upsert({ key: b.key, value: b.value, updated_by: me.name, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return json({ ok: true });
  } catch (e) { return fail(e); }
}
