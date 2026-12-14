import { NextResponse, type NextRequest } from 'next/server';
import { DASHBOARD_HTML } from '@/lib/dashboard-html';
import { getMe } from '@/lib/session';
import { clientPrices } from '@/lib/prices';

export const dynamic = 'force-dynamic';

// The dashboard. The browser gets this person's name and their resolved prices, never their zone.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.redirect(new URL('/signin?error=access', request.nextUrl.origin));
  const zone = me.agency?.zone ?? 0;
  const payload = {
    name: me.name, email: me.email, phone: me.phone, role: me.role,
    agency: me.agency ? { name: me.agency.name } : null,
    prices: clientPrices(zone, me.agency?.rates),
  };
  const json = JSON.stringify(payload).replace(/</g, '\\u003c');
  const html = DASHBOARD_HTML.replace('<head>', `<head>\n<script>window.__ME=${json};</script>`);
  return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
