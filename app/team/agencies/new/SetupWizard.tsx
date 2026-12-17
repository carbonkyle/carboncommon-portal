'use client';
import { useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setupAgency } from '../../actions';

type Item = { id: string; name: string; group: string; unit: string; price: [number, number, number] };
type P = { full_name: string; email: string; phone: string; role: 'agent' | 'agency_admin' };
const STEPS = ['Agency', 'Prices', 'Agents', 'Check and finish'];
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-AU');
const blank = (): P => ({ full_name: '', email: '', phone: '', role: 'agent' });
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export default function SetupWizard({ items, zones, notion, existing }: { items: Item[]; zones: string[]; notion: { name: string; count: number }[]; existing: string[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [d, setD] = useState({ name: '', notion: '', phone: '', contact: '', contactEmail: '', accountsEmail: '', abn: '', xero: '', fbPage: '', adAccount: '', notes: '' });
  const addr = useRef<HTMLInputElement>(null);
  const [zone, setZone] = useState(0);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<P[]>([blank()]);
  const [paste, setPaste] = useState('');
  const [inviteNow, setInviteNow] = useState(true);
  const [err, setErr] = useState('');
  const [busy, start] = useTransition();
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });

  const nRate = (id: string) => { const v = (rates[id] || '').replace(/[$,\s]/g, ''); return v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v)); };
  const final = (it: Item) => nRate(it.id) ?? it.price[zone];
  const setRatesObj = useMemo(() => Object.fromEntries(items.map((it) => [it.id, nRate(it.id)]).filter(([, v]) => v != null)), [rates, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const realPeople = people.filter((p) => p.full_name.trim() || p.email.trim());
  const notionName = (d.notion || d.name).trim();
  const onNotion = notion.find((x) => x.name.toLowerCase() === notionName.toLowerCase());
  const dup = existing.some((n) => n.toLowerCase() === d.name.trim().toLowerCase());

  function check(s: number): string {
    if (s === 0) {
      if (!d.name.trim()) return 'Give the agency a name.';
      if (dup) return `${d.name.trim()} is already set up. Open it from Agencies instead.`;
      for (const [k, label] of [['contactEmail', 'main contact email'], ['accountsEmail', 'accounts email']] as const) if (d[k].trim() && !emailOk(d[k])) return `The ${label} doesn't look right.`;
    }
    if (s === 1) { const bad = items.find((it) => (rates[it.id] || '').trim() && nRate(it.id) == null); if (bad) return `The set price for ${bad.name} isn't a number.`; }
    if (s === 2) {
      const bad = realPeople.find((p) => !p.full_name.trim() || !emailOk(p.email)); if (bad) return `${bad.full_name || bad.email || 'Someone'} needs a name and a proper email.`;
      const seen = new Set<string>(); for (const p of realPeople) { const e = p.email.trim().toLowerCase(); if (seen.has(e)) return `${e} is in the list twice.`; seen.add(e); }
    }
    return '';
  }
  function go(to: number) {
    if (to > step) for (let s = step; s < to; s++) { const m = check(s); if (m) { setErr(m); setStep(s); return; } }
    setErr(''); setStep(to); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function addPasted() {
    const rows = paste.split(/\n+/).map((l) => l.split(/\t|,|;/).map((x) => x.trim())).filter((r) => r.some(Boolean));
    const got: P[] = rows.map((r) => {
      const email = r.find((x) => x.includes('@')) || '', phone = r.find((x) => /^[+\d][\d\s()-]{7,}$/.test(x)) || '';
      const full_name = r.find((x) => x && x !== email && x !== phone && !/^(agent|admin|agency admin)$/i.test(x)) || '';
      return { full_name, email, phone, role: (r.some((x) => /admin/i.test(x)) ? 'agency_admin' : 'agent') as P['role'] };
    }).filter((p) => p.email || p.full_name);
    if (!got.length) { setErr('Nothing to add. Put one person per line: name, email, mobile.'); return; }
    setPeople([...realPeople, ...got]); setPaste(''); setErr('');
  }
  const previewUrl = `/api/appraisal?view=1&zone=${zone}&rates=${encodeURIComponent(JSON.stringify(setRatesObj))}&name=${encodeURIComponent(d.name.trim())}`;

  function finish() {
    for (let s = 0; s < 3; s++) { const m = check(s); if (m) { setErr(m); setStep(s); return; } }
    setErr('');
    start(async () => {
      const r = await setupAgency({
        name: d.name, office_address: addr.current?.value || '', zone, rates: setRatesObj,
        details: { notion: notionName, phone: d.phone.trim() || undefined, contact: d.contact.trim() || undefined, contactEmail: d.contactEmail.trim() || undefined, accountsEmail: d.accountsEmail.trim() || undefined, abn: d.abn.trim() || undefined, xero: d.xero.trim() || undefined, fbPage: d.fbPage.trim() || undefined, adAccount: d.adAccount.trim() || undefined, notes: d.notes.trim() || undefined },
        people: realPeople.map((p) => ({ ...p, email: p.email.trim().toLowerCase() })), inviteNow,
      });
      if (!r.ok || !r.id) { setErr(r.error || 'Could not save. Try again.'); return; }
      const q = new URLSearchParams({ setup: '1', invited: String(r.invited || 0) });
      if (r.failed?.length) q.set('failed', r.failed.join('\n'));
      if (r.held) q.set('nocol', '1');
      router.push(`/team/agencies/${r.id}?${q}`);
    });
  }

  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <div className="su">
      <p><a href="/team/agencies" className="muted">← Agencies</a></p>
      <header className="su-head"><h2>Set up an agency</h2><p className="note">Everything the portal needs for a new client: their details, their prices, their agents and their appraisal document.</p></header>
      <ol className="su-steps">{STEPS.map((s, i) => (
        <li key={s} className={i === step ? 'now' : i < step ? 'done' : ''}><button type="button" onClick={() => go(i)} disabled={busy}><i>{i < step ? '✓' : i + 1}</i><span>{s}</span></button></li>
      ))}</ol>

      <section className="card su-card" hidden={step !== 0}>
        <h3>The agency</h3>
        <div className="grid2">
          <label className="f">Agency name *<input value={d.name} onChange={set('name')} placeholder="LJ Hooker Double Bay" autoFocus /></label>
          <label className="f">Name on Notion listings<input value={d.notion} onChange={set('notion')} list="su-notion" placeholder={d.name || 'Same as the agency name'} /></label>
        </div>
        <datalist id="su-notion">{notion.map((n) => <option key={n.name} value={n.name}>{n.count} listings</option>)}</datalist>
        <p className={onNotion ? 'ok' : 'note'}>{!notionName ? 'Listings in Notion are matched to this agency by this name, exactly as it is written there.' : onNotion ? `Matches ${onNotion.count} listing${onNotion.count === 1 ? '' : 's'} already in Notion. Their agents will see them straight away.` : 'No Notion listings use this name yet. That’s fine for a new client; new bookings will use it.'}</p>
        {!!notion.length && !onNotion && <div className="su-chips"><span className="note">On Notion, not set up yet:</span>{notion.slice(0, 8).map((n) => <button type="button" key={n.name} className="tag" onClick={() => setD({ ...d, notion: n.name, name: d.name || n.name })}>{n.name} · {n.count}</button>)}</div>}
        <div className="grid2">
          <label className="f">Office address<input ref={addr} data-addr="full" autoComplete="off" placeholder="Shop 1, 2 Knox Street, Double Bay" /></label>
          <label className="f">Office phone<input value={d.phone} onChange={set('phone')} type="tel" placeholder="02 9327 0000" /></label>
          <label className="f">Main contact<input value={d.contact} onChange={set('contact')} placeholder="Principal or office manager" /></label>
          <label className="f">Main contact email<input value={d.contactEmail} onChange={set('contactEmail')} type="email" /></label>
        </div>
        <h3>Billing</h3>
        <div className="grid2">
          <label className="f">Accounts email (invoices go here)<input value={d.accountsEmail} onChange={set('accountsEmail')} type="email" placeholder="accounts@agency.com.au" /></label>
          <label className="f">ABN<input value={d.abn} onChange={set('abn')} inputMode="numeric" placeholder="12 345 678 901" /></label>
          <label className="f">Xero contact name<input value={d.xero} onChange={set('xero')} placeholder={d.name || 'As it appears in Xero'} /></label>
        </div>
        <h3>Ads</h3>
        <div className="grid2">
          <label className="f">Facebook Page<input value={d.fbPage} onChange={set('fbPage')} placeholder="facebook.com/ljhookerdoublebay" /></label>
          <label className="f">Meta ad account ID (if they have one)<input value={d.adAccount} onChange={set('adAccount')} inputMode="numeric" placeholder="act_1234567890" /></label>
        </div>
        <label className="f">Notes<textarea value={d.notes} onChange={set('notes')} rows={3} placeholder="How they like to book, key access, anything the team should know" /></label>
      </section>

      <section className="card su-card" hidden={step !== 1}>
        <h3>Price list</h3>
        <div className="su-seg" role="radiogroup" aria-label="Price list">{zones.map((z, i) => <button key={z} type="button" role="radio" aria-checked={zone === i} onClick={() => setZone(i)}>{z}</button>)}</div>
        <p className="note">Pick their list, then set any prices that differ. Agents only ever see the final price, never the zone.</p>
        <div className="su-ph" aria-hidden="true"><span /><span>{zones[zone]}</span><span>Set price</span><span>They pay</span></div>
        {groups.map((g) => (
          <div key={g} className="su-pg"><p className="su-lab">{g}</p>
            <ul className="su-prices">{items.filter((it) => it.group === g).map((it) => (
              <li key={it.id}><span><b>{it.name}</b>{it.unit && <small>{it.unit}</small>}</span>
                <span className="muted">{money(it.price[zone])}</span>
                <input value={rates[it.id] || ''} onChange={(e) => setRates({ ...rates, [it.id]: e.target.value })} inputMode="numeric" placeholder="Set price" aria-label={`Set price for ${it.name}`} />
                <b className={nRate(it.id) != null ? 'su-set' : ''}>{money(final(it))}</b></li>
            ))}</ul>
          </div>
        ))}
        <a className="btn" href={previewUrl} target="_blank" rel="noopener">Preview their appraisal document</a>
      </section>

      <section className="card su-card" hidden={step !== 2}>
        <h3>Agents</h3>
        <p className="note">Each person gets their own sign-in. Agents see their own listings; agency admins see everyone’s at the agency. You can add more later.</p>
        <div className="su-people">{people.map((p, i) => (
          <div className="su-person" key={i}>
            <input value={p.full_name} onChange={(e) => setPeople(people.map((x, j) => j === i ? { ...x, full_name: e.target.value } : x))} placeholder="Full name" aria-label="Full name" />
            <input value={p.email} onChange={(e) => setPeople(people.map((x, j) => j === i ? { ...x, email: e.target.value } : x))} type="email" placeholder="Email" aria-label="Email" />
            <input value={p.phone} onChange={(e) => setPeople(people.map((x, j) => j === i ? { ...x, phone: e.target.value } : x))} type="tel" placeholder="Mobile" aria-label="Mobile" />
            <select value={p.role} onChange={(e) => setPeople(people.map((x, j) => j === i ? { ...x, role: e.target.value as P['role'] } : x))} aria-label="Role"><option value="agent">Agent</option><option value="agency_admin">Agency admin</option></select>
            <button type="button" className="btn su-x" onClick={() => setPeople(people.length > 1 ? people.filter((_, j) => j !== i) : [blank()])} aria-label="Remove">✕</button>
          </div>
        ))}</div>
        <button type="button" className="btn" onClick={() => setPeople([...people, blank()])}>+ Add a person</button>
        <details className="su-paste"><summary>Paste a list from a spreadsheet</summary>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} placeholder={'One person per line: name, email, mobile\nSam Whitlock, sam@agency.com.au, 0412 345 678'} />
          <button type="button" className="btn" onClick={addPasted}>Add these people</button>
        </details>
      </section>

      <section className="card su-card" hidden={step !== 3}>
        <h3>Check and finish</h3>
        <div className="su-sum">
          <div><p className="su-lab">Agency</p><b>{d.name || '—'}</b><span className="muted">{[addr.current?.value, d.phone].filter(Boolean).join(' · ') || 'No address or phone'}</span><span className="muted">Notion name: {notionName || '—'}{onNotion ? ` (${onNotion.count} listings)` : ''}</span>{(d.accountsEmail || d.abn) && <span className="muted">Billing: {[d.accountsEmail, d.abn && 'ABN ' + d.abn].filter(Boolean).join(' · ')}</span>}<button type="button" className="su-edit" onClick={() => go(0)}>Edit</button></div>
          <div><p className="su-lab">Prices</p><b>{zones[zone]}{Object.keys(setRatesObj).length ? `, ${Object.keys(setRatesObj).length} set price${Object.keys(setRatesObj).length === 1 ? '' : 's'}` : ''}</b>
            <span className="muted">{items.filter((it) => ['pm', 'sm', 'premium'].includes(it.id)).map((it) => `${it.name} ${money(final(it))}`).join(' · ')}</span><button type="button" className="su-edit" onClick={() => go(1)}>Edit</button></div>
          <div><p className="su-lab">Agents</p><b>{realPeople.length ? `${realPeople.length} ${realPeople.length === 1 ? 'person' : 'people'}` : 'No one yet'}</b>
            {realPeople.map((p) => <span key={p.email} className="muted">{p.full_name} · {p.email}{p.role === 'agency_admin' ? ' · admin' : ''}</span>)}<button type="button" className="su-edit" onClick={() => go(2)}>Edit</button></div>
          <div><p className="su-lab">Appraisal document</p><b>Listing Marketing Guide with their prices</b><span className="muted">Shows in their portal under Appraisal document and updates when their prices change.</span><a className="su-edit" href={previewUrl} target="_blank" rel="noopener">Preview</a></div>
        </div>
        {!!realPeople.length && <div className="su-inv" role="radiogroup" aria-label="Invites">
          <label><input type="radio" checked={inviteNow} onChange={() => setInviteNow(true)} /><span><b>Send their invites now</b><small>Each person gets an email with a sign-in link.</small></span></label>
          <label><input type="radio" checked={!inviteNow} onChange={() => setInviteNow(false)} /><span><b>Hold the invites</b><small>Save everyone now and send the emails later from the agency page.</small></span></label>
        </div>}
      </section>

      {err && <p className="err" role="alert">{err}</p>}
      <div className="su-nav">
        {step > 0 ? <button type="button" className="btn" onClick={() => go(step - 1)} disabled={busy}>Back</button> : <span />}
        {step < 3 ? <button type="button" className="btn go" onClick={() => go(step + 1)}>Next: {STEPS[step + 1]}</button>
          : <button type="button" className="btn go" onClick={finish} disabled={busy}>{busy ? 'Setting up…' : realPeople.length && inviteNow ? 'Set up and send invites' : 'Set up the agency'}</button>}
      </div>
    </div>
  );
}
