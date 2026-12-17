import { type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { clientPrices } from '@/lib/prices';
import { buildAppraisal } from '@/lib/appraisal';

export const maxDuration = 30;

// GET /api/appraisal  →  the Listing Marketing Guide PDF with the signed-in agency's prices.
// Team can pass ?agency=<id> to make one for any agency.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return new Response('Sign in again.', { status: 401 });
  let name = me.agency?.name || '', zone = me.agency?.zone ?? 0, rates: Record<string, number> | null = me.agency?.rates || null;
  const want = request.nextUrl.searchParams.get('agency');
  if (me.role === 'team' && want) {
    const { data: a } = await supabaseAdmin().from('agencies').select('name, zone, rates').eq('id', want).maybeSingle();
    if (!a) return new Response('Not found', { status: 404 });
    name = a.name; zone = a.zone ?? 0; rates = (a.rates || {}) as Record<string, number>;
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
