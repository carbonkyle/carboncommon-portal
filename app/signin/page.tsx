import SignInForm from './SignInForm';
import { supabaseReady } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  link: 'That sign-in link has expired or was already used. Send yourself a new one.',
  access: "You're signed in, but this email hasn't been set up yet. Ask Carbon Common to invite you.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="door">
      <div className="door-img">
        <img src="/brand/door.jpg" alt="" />
        <div className="door-cap">
          <span className="brand">
            <svg width="26" height="26" viewBox="0 0 40 40" aria-hidden="true"><circle cx="9.15" cy="30.85" r="9.15" fill="currentColor" /><circle cx="30.85" cy="9.15" r="9.15" fill="currentColor" /></svg>
            carbon common
          </span>
          <p className="door-q">Media, socials and listing campaigns, booked and tracked in one place.</p>
        </div>
      </div>
      <div className="door-f">
        <section className="card door-card">
          <h1>Sign in</h1>
          <p className="sub">For agents working with Carbon Common.</p>
          {supabaseReady() ? <SignInForm initialError={error ? ERRORS[error] : undefined} /> : <p className="note">Sign-in isn&apos;t connected yet. Connect Supabase in Vercel (see the README).</p>}
        </section>
        <section className="card door-card alt">
          <h2>New to Carbon Common?</h2>
          <p>Book a 20-minute meeting. We come to your office and show you what one of your live listings would get.</p>
          <a className="btn go" href="https://carboncommon.com.au/book">Book a meeting</a>
        </section>
      </div>
    </div>
  );
}
