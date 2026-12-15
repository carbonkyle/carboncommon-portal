import SignInForm from './SignInForm';
import { supabaseReady } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

// Swap for the Sydney CBD sunset drone shot: drop it in public/brand/ and change this path.
const PHOTO = '/brand/signin.jpg';

const ERRORS: Record<string, string> = {
  link: 'That sign-in link has expired or was already used. Send yourself a new one.',
  access: "You're signed in, but this email hasn't been set up yet. Ask Carbon Common to invite you.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="door">
      <div className="door-img">
        <img src={PHOTO} alt="" />
        <div className="door-cap">
          <span className="brand">
            <svg width="26" height="26" viewBox="0 0 40 40" aria-hidden="true"><circle cx="9.15" cy="30.85" r="9.15" fill="currentColor" /><circle cx="30.85" cy="9.15" r="9.15" fill="currentColor" /></svg>
            carbon common
          </span>
          <p className="door-q">Media, socials and listing campaigns, booked and tracked in one place.</p>
        </div>
      </div>
      <div className="door-f">
        <section className="card tray door-card">
          <div className="tray-hd">Client login</div>
          <div className="inset">
            <h1>Sign in</h1>
            <p className="sub">For agents working with Carbon Common.</p>
            {supabaseReady() ? <SignInForm initialError={error ? ERRORS[error] : undefined} /> : <p className="note">Sign-in isn&apos;t connected yet. Connect Supabase in Vercel (see the README).</p>}
          </div>
        </section>
        <section className="card tray door-card">
          <div className="tray-hd">New to Carbon Common?</div>
          <div className="inset">
            <p>Book a 20-minute meeting. We come to your office and show you what one of your live listings would get.</p>
            <a className="btn go" href="https://carboncommon.com.au/book">Book a meeting</a>
          </div>
        </section>
      </div>
    </div>
  );
}
