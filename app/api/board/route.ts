import { NextResponse } from 'next/server';
import { getMe } from '@/lib/session';
import { notionReady, boardData } from '@/lib/notion';
import { PLAN_MONTHLY, GOAL_YEAR, REVENUE_GOAL } from '@/lib/board-plan';
import { googleReady } from '@/lib/google';
import { callList, type CallData } from '@/lib/calls';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

// Data for the office growth board (/team/board). Carbon Common team only.
// Everything comes from the Portal Project Tracker in Notion: revenue is each booked job's invoice total.
// Kept for 5 minutes so a TV left open all day doesn't hammer Notion.
const KEEP = 5 * 60 * 1000;
let cache: { at: number; data: Awaited<ReturnType<typeof boardData>> } | null = null;
let callCache: { at: number; data: CallData } | null = null;

export async function GET() {
  const me = await getMe();
  if (!me || me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });

  const errors: Record<string, string> = {};
  const now = Date.now();
  if (!notionReady()) errors.notion = 'Notion not connected';
  else if (!cache || now - cache.at > KEEP) {
    try { cache = { at: now, data: await boardData() }; }
    catch (e) { console.error('board notion failed', e); errors.notion = 'Notion unavailable'; }
  }

  if (!googleReady()) errors.calls = 'Google not connected';
  else if (!callCache || now - callCache.at > KEEP) {
    try { callCache = { at: now, data: await callList() }; }
    catch (e) { console.error('board call list failed', e); errors.calls = 'Call list unavailable'; }
  }

  // Client agencies for the region map: every agency in the portal with its office address and how many agents it has.
  let agencies: { name: string; address: string; agents: number }[] | null = null;
  try {
    const db = supabaseAdmin();
    const [{ data: ag }, { data: people }] = await Promise.all([
      db.from('agencies').select('id, name, office_address'),
      db.from('profiles').select('agency_id, role').in('role', ['agent', 'agency_admin']),
    ]);
    const count: Record<string, number> = {};
    for (const p of people || []) if (p.agency_id) count[p.agency_id] = (count[p.agency_id] || 0) + 1;
    agencies = (ag || []).map((a) => ({ name: a.name, address: a.office_address || '', agents: count[a.id] || 0 }));
  } catch (e) { console.error('board agencies failed', e); errors.agencies = 'Agencies unavailable'; }

  const n = cache?.data;
  return NextResponse.json({
    at: new Date(cache?.at ?? now).toISOString(),
    goal: { year: GOAL_YEAR, revenue: REVENUE_GOAL },
    plan: PLAN_MONTHLY,
    jobs: n ? n.jobs.map((j) => ({
      id: j.id, address: j.addr, suburb: j.sub, agency: j.agency, package: j.pkg, stage: j.stage, invoice_total: j.invoice,
      shoot_start: j.shoot?.start ?? null, shoot_is_time: j.shoot?.start?.includes('T') ? 1 : 0,
    })) : null,
    deliv: n ? n.deliverables.map((d) => ({ job: d.job, type: d.type, status: d.status, due: d.due })) : null,
    calls: callCache?.data ?? null,
    agencies,
    errors,
  }, { headers: { 'cache-control': 'private, no-store' } });
}
