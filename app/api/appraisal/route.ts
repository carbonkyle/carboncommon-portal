import { type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { clientPrices, ratesFor } from '@/lib/prices';
import { buildAppraisal } from '@/lib/appraisal';

export const maxDuration = 30;

// GET /api/appraisal  →  the Listing Marketing Guide PDF with the signed-in agency's prices.
// Team can pass ?agency=<id> to make one for any agency.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return new Response('Sign in again.', { status: 401 });
  let name = me.agency?.name || '', zone = me.agency?.zone ?? 0, rates: Record<string, number> | null = me.agency ? ratesFor(me.agency.rates, me.agency.agentRates, me.email) as Record<string, number> : null;   // an agent's booklet shows their own prices
  const q = request.nextUrl.searchParams, want = q.get('agency');
  if (me.role === 'team' && want) {
    const { data: a } = await supabaseAdmin().from('agencies').select('name, zone, rates').eq('id', want).maybeSingle();
    if (!a) return new Response('Not found', { status: 404 });
    name = a.name; zone = a.zone ?? 0; rates = (a.rates || {}) as Record<string, number>;
  }
  // team preview while setting up an agency that isn't saved yet: ?zone=0..2&rates={"pm":800}
  if (me.role === 'team' && !want && q.has('zone')) {
    zone = Math.min(2, Math.max(0, parseInt(q.get('zone') || '0', 10) || 0));
    try { rates = JSON.parse(q.get('rates') || '{}'); } catch { rates = {}; }
    name = (q.get('name') || '').slice(0, 80);
  }
  const bytes = await buildAppraisal(clientPrices(zone, rates), name || undefined);
  const file = `Listing Marketing Guide${name ? ' - ' + name.replace(/[^\p{L}\p{N} ._-]/gu, '') : ''}.pdf`;
  const inline = request.nextUrl.searchParams.get('view') === '1';
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${file}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
