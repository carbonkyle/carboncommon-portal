'use client';
import { useState } from 'react';

export default function SmsTest({ ready, from }: { ready: boolean; from: string }) {
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await fetch('/api/sms-test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false); setMsg(r.ok ? ['ok', 'Sent. Check your phone.'] : ['err', j.error || 'Could not send.']);
  }
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 20 }}>
      <div>
        <h2>Shoot-morning texts</h2>
        <p className="note" style={{ marginTop: 4 }}>At 7am on shoot days the agent gets a text with the address and time. Each job shows when it went out (Morning text in Notion).</p>
      </div>
      {!ready ? <p className="note">Waiting on the Sinch keys in Vercel (SINCH_API_KEY, SINCH_API_SECRET and SMS_FROM).</p> : (
        <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p>Sending as <b>{from || 'your Sinch default number'}</b></p>
          <label className="f">Send a test to<input type="tel" value={to} onChange={(e) => setTo(e.target.value)} placeholder="0478 107 244" required /></label>
          {msg && <p className={msg[0]}>{msg[1]}</p>}
          <button className="btn go" disabled={busy} style={{ alignSelf: 'flex-start' }}>{busy ? 'Sending…' : 'Send test text'}</button>
        </form>
      )}
    </section>
  );
}
