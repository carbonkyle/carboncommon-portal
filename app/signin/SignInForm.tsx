'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

// Email + password by default. The emailed link is there for first time in, or a forgotten password.
export default function SignInForm({ initialError }: { initialError?: string }) {
  const [mode, setMode] = useState<'password' | 'link'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState(initialError || '');

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes('@')) { setError('Enter your work email.'); return; }
    if (!password) { setError('Enter your password.'); return; }
    setState('busy'); setError('');
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setState('idle'); setError("That email and password don't match. No password yet? Use the emailed link below."); return; }
    location.href = '/';
  }
  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes('@')) { setError('Enter your work email.'); return; }
    setState('busy'); setError('');
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}/auth/callback` },   // invite-only
    });
    if (error) {
      setState('idle');
      setError(/not found|signups not allowed/i.test(error.message) ? "This email isn't set up yet. Ask Carbon Common to invite you." : 'Something went wrong sending the link. Try again in a minute.');
      return;
    }
    setState('sent');
  }

  if (state === 'sent') return <p className="ok">Check {email} for your sign-in link. Once you&apos;re in, set a password and you won&apos;t need the email again.</p>;
  const swap = (m: 'password' | 'link') => () => { setMode(m); setError(''); };
  return mode === 'password' ? (
    <form onSubmit={signIn} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="f">Work email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.com.au" autoComplete="username" required /></label>
      <label className="f">Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
      {error && <p className="err">{error}</p>}
      <button className="btn go wide" disabled={state === 'busy'}>{state === 'busy' ? 'Signing in…' : 'Sign in'}</button>
      <p className="note">First time, or forgot your password? <button type="button" className="linkish" onClick={swap('link')}>Email me a sign-in link</button></p>
    </form>
  ) : (
    <form onSubmit={sendLink} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="f">Work email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.com.au" autoComplete="email" required /></label>
      {error && <p className="err">{error}</p>}
      <button className="btn go wide" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Email me a sign-in link'}</button>
      <p className="note">We email you a link that signs you in. <button type="button" className="linkish" onClick={swap('password')}>Use my password instead</button></p>
    </form>
  );
}
