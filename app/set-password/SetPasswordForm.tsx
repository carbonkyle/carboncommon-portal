'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function SetPasswordForm({ email, skip }: { email: string; skip: boolean }) {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) { setError('Use at least 8 characters.'); return; }
    setBusy(true); setError('');
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw, data: { pw_set: true } });
    if (error) { setBusy(false); setError(/same|different/i.test(error.message) ? 'Pick a different password from your last one.' : /weak|short|pwned|leak/i.test(error.message) ? 'That password is too easy to guess. Try a longer one.' : 'Could not save it. Try again.'); return; }
    location.href = '/';
  }
  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <input type="email" value={email} autoComplete="username" readOnly hidden />
      <label className="f">Password<input type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" minLength={8} required autoFocus /></label>
      <label className="chk"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
      {error && <p className="err">{error}</p>}
      <button className="btn go wide" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      {skip && <p className="note"><a href="/">Skip for now</a>. You can set one later from the bottom of the sidebar.</p>}
    </form>
  );
}
