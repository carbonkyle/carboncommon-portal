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
          <svg className="door-logo" width="40" height="40" viewBox="0 0 40 40" role="img" aria-label="Carbon Common" style={{ overflow: 'visible' }}>
            <defs><filter id="goo-door" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur in="SourceGraphic" stdDeviation="2.2" /><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" /></filter></defs>
            <g filter="url(#goo-door)" fill="currentColor"><circle className="cc-m1" cx="9.15" cy="30.85" r="9.15" /><circle className="cc-m2" cx="30.85" cy="9.15" r="9.15" /></g>
          </svg>
          <p className="door-q">Carbon Common Portal</p>
        </div>
      </div>
      <div className="card tray door-panel">
        <div className="tray-hd">Client login</div>
        <div className="inset door-in">
          <div className="door-main">
            <h1>Sign in</h1>
            <p className="sub">For agents working with Carbon Common.</p>
            {supabaseReady() ? <SignInForm initialError={error ? ERRORS[error] : undefined} /> : <p className="note">Sign-in isn&apos;t connected yet. Connect Supabase in Vercel (see the README).</p>}
          </div>
          <div className="door-new">
            <div>
              <h2>New to Carbon Common?</h2>
              <p>Book a 20-minute meeting. We come to your office and show you what one of your live listings would get.</p>
            </div>
            <a className="btn go" href="https://carboncommon.com.au/book">Book a meeting</a>
          </div>
          <p className="door-help">Need a hand? <a href="mailto:hello@carboncommon.com.au">hello@carboncommon.com.au</a> · <a href="tel:0478107244">0478 107 244</a></p>
        </div>
      </div>
    </div>
  );
}
