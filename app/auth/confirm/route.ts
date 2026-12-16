import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseServer } from '@/lib/supabase/server';

// Sign-in and invite emails link here (see README: email templates).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const token_hash = searchParams.get('token_hash'), type = searchParams.get('type') as EmailOtpType | null;
  if (token_hash && type) {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.verifyOtp({ token_hash, type });
    // First time in (or never set one): offer a password so next time is just email + password
    if (!error) return NextResponse.redirect(new URL(data.user?.user_metadata?.pw_set ? '/' : '/set-password', origin));
  }
  return NextResponse.redirect(new URL('/signin?error=link', origin));
}
