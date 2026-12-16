'use client';
import { useState } from 'react';

type Out = { accounts?: { name: string; id: string }[]; pages?: string[]; campaign?: { name: string; status: string; impr: number; reach: number; clicks: number; enq: number } | null; campaignError?: string; error?: string };

export default function MetaCheck({ ready }: { ready: boolean }) {
  const [link, setLink] = useState('');
  const [out, setOut] = useState<Out | null>(null);
  const [busy, setBusy] = useState(false);
  async function check(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setOut(null);
    const r = await fetch('/api/meta-check' + (link ? '?campaign=' + encodeURIComponent(link) : ''));
    setOut(await r.json().catch(() => ({ error: 'Could not reach the portal.' }))); setBusy(false);
  }
  const n = (v: number) => v.toLocaleString('en-AU');
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 20 }}>
      <div>
        <h2>Meta campaigns</h2>
        <p className="note" style={{ marginTop: 4 }}>Paste a campaign&apos;s Ads Manager link into the job&apos;s Meta campaign field in Notion. Its views, reach, clicks and enquiries then show on the listing, refreshed every 15 minutes.</p>
      </div>
      {!ready ? <p className="note">Waiting on META_TOKEN in Vercel.</p> : (
        <form onSubmit={check} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="f">Campaign link (optional)<input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Ads Manager link or campaign ID" /></label>
          <button className="btn go" disabled={busy} style={{ alignSelf: 'flex-start' }}>{busy ? 'Checking…' : 'Check connection'}</button>
          {out?.error && <p className="err">{out.error}</p>}
          {out?.accounts && <p className="ok">Connected. Ad accounts: {out.accounts.length ? out.accounts.map((a) => a.name).join(', ') : 'none yet'}.{out.pages?.length ? ` Pages: ${out.pages.join(', ')}.` : ''}</p>}
          {out?.campaign && out.campaign.impr > 0 && <p>{out.campaign.name} ({out.campaign.status.toLowerCase()}): {n(out.campaign.impr)} views, {n(out.campaign.reach)} people, {n(out.campaign.clicks)} clicks{out.campaign.enq ? `, ${n(out.campaign.enq)} enquiries` : ''}.</p>}
          {out?.campaignError && <p className="err">{out.campaignError}</p>}
        </form>
      )}
    </section>
  );
}
