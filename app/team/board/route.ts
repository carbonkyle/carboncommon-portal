import { NextResponse, type NextRequest } from 'next/server';
import { BOARD_HTML } from '@/lib/board-html';
import { getMe } from '@/lib/session';

export const dynamic = 'force-dynamic';

// The office growth board: a full-screen page for the office TV or projector. Team only.
// It draws itself at 1920x1080, scales to any screen, and reads its numbers from /api/board.
export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.redirect(new URL('/signin', request.nextUrl.origin));
  if (me.role !== 'team') return NextResponse.redirect(new URL('/', request.nextUrl.origin));
  return new NextResponse(BOARD_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
