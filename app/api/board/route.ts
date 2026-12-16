import { NextResponse } from 'next/server';
import { getMe } from '@/lib/session';
import { notionReady, boardData } from '@/lib/notion';
import { xeroReady, salesInvoices, type BoardInvoice } from '@/lib/xero';
import { PLAN_MONTHLY, GOAL_YEAR, REVENUE_GOAL } from '@/lib/board-plan';

export const dynamic = 'force-dynamic';

// Data for the office growth board (/team/board). Carbon Common team only.
// Xero and Notion answers are kept for 10 minutes so a TV left open all day doesn't hammer either API.
const KEEP = 10 * 60 * 1000;
let xeroCache: { at: number; data: BoardInvoice[] } | null = null;
let notionCache: { at: number; data: Awaited<ReturnType<typeof boardData>> } | null = null;

export async function GET() {
  const me = await getMe();
  if (!me || me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });

  const errors: Record<string, string> = {};
  const now = Date.now();

  if (!xeroReady()) errors.xero = 'Xero not connected';
  else if (!xeroCache || now - xeroCache.at > KEEP) {
    try { xeroCache = { at: now, data: await salesInvoices('2025-07-01') }; }
    catch (e) { console.error('board xero failed', e); errors.xero = 'Xero unavailable'; }
  }

  if (!notionReady()) errors.notion = 'Notion not connected';
  else if (!notionCache || now - notionCache.at > KEEP) {
    try { notionCache = { at: now, data: await boardData() }; }
    catch (e) { console.error('board notion failed', e); errors.notion = 'Notion unavailable'; }
  }

  const n = notionCache?.data;
  const body = {
    at: new Date(Math.min(xeroCache?.at ?? now, notionCache?.at ?? now)).toISOString(),
    goal: { year: GOAL_YEAR, revenue: REVENUE_GOAL },
    plan: PLAN_MONTHLY,
    invoices: xeroCache?.data ?? null,
    jobs: n ? n.jobs.map((j) => ({
      id: j.id, address: j.addr, suburb: j.sub, agency: j.agency, package: j.pkg, stage: j.stage,
      shoot_start: j.shoot?.start ?? null, shoot_is_time: j.shoot?.start?.includes('T') ? 1 : 0,
    })) : null,
    deliv: n ? n.deliverables.map((d) => ({ job: d.job, type: d.type, status: d.status, due: d.due })) : null,
    errors,
  };
  return NextResponse.json(body, { headers: { 'cache-control': 'private, no-store' } });
}
