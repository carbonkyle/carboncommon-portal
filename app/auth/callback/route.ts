import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

// Fallback for the default Supabase links (?code=...).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  if (code) {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.exchangeCodeForSession(code);
    // First time in (or never set one): offer a password so next time is just email + password
    if (!error) return NextResponse.redirect(new URL(data.user?.user_metadata?.pw_set ? '/' : '/set-password', origin));
  }
  return NextResponse.redirect(new URL('/signin?error=link', origin));
}
