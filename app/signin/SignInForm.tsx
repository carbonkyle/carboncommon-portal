'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function SignInForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState(initialError || '');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes('@')) { setError('Enter your work email.'); return; }
    setState('sending'); setError('');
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

  if (state === 'sent') return <p className="ok">Check {email} for your sign-in link. It works once, on this device.</p>;
  return (
    <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="f">Work email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.com.au" autoComplete="email" required /></label>
      {error && <p className="err">{error}</p>}
      <button className="btn go wide" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}</button>
      <p className="note">No password. We email you a link that signs you in on this device.</p>
    </form>
  );
}
