'use client';
import { useMemo, useState, useTransition } from 'react';
import { updateListing, cancelListing, restoreListing, deleteListing } from './actions';

type Row = {
  id: string; addr: string; sub: string; agency: string; agent: string; agentEmail: string; agentPhone: string;
  stage: string; pkg: string; shoot: string | null; invoice: number | null; drive: string; url: string; created: string;
};
const STAGES = ['Booked', 'Shot', 'Editing', 'With agent', 'Delivered', 'Sold', 'Cancelled'];
const when = (iso: string | null) => iso
  ? new Date(iso).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', '')
  : 'No shoot time';
const money = (n: number | null) => n == null ? '—' : '$' + n.toLocaleString('en-AU');

export default function ListingsTable({ rows, agencies }: { rows: Row[]; agencies: string[] }) {
  const [q, setQ] = useState('');
  const [ag, setAg] = useState('');
  const [st, setSt] = useState('open');
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [withDrive, setWithDrive] = useState(false);
  const [msg, setMsg] = useState<{ id: string; text: string; bad?: boolean } | null>(null);
  const [busy, start] = useTransition();

  const list = useMemo(() => rows
    .filter((r) => !ag || r.agency === ag)
    .filter((r) => st === 'all' || (st === 'open' ? r.stage !== 'Cancelled' : r.stage === st))
    .filter((r) => !q || `${r.addr} ${r.sub} ${r.agent} ${r.agency}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.shoot || b.created).localeCompare(a.shoot || a.created)), [rows, q, ag, st]);
  const allAgencies = useMemo(() => [...new Set([...agencies, ...rows.map((r) => r.agency).filter(Boolean)])].sort(), [agencies, rows]);

  function run(id: string, fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) {
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { id, text: ok } : { id, text: r.error || 'Something went wrong.', bad: true });
      if (r.ok) { setOpen(null); setConfirm(null); setWithDrive(false); }
    });
  }

  return (
    <div className="tl">
      <div className="tl-bar">
        <input type="search" placeholder="Search address, agent or agency" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search listings" />
        <select value={ag} onChange={(e) => setAg(e.target.value)} aria-label="Agency"><option value="">All agencies</option>{allAgencies.map((a) => <option key={a}>{a}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)} aria-label="Stage">
          <option value="open">All but cancelled</option><option value="all">Everything</option>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <span className="note">{list.length} {list.length === 1 ? 'listing' : 'listings'}</span>
      </div>

      <ul className="tl-list">
        {list.map((r) => (
          <li key={r.id} className={`tl-row${r.stage === 'Cancelled' ? ' off' : ''}${open === r.id ? ' open' : ''}`}>
            <div className="tl-main">
              <div className="tl-what">
                <b>{r.addr}</b>
                <small>{[r.sub, r.agency || 'No agency', r.agent].filter(Boolean).join(' · ')}</small>
                <small>{when(r.shoot)}{r.pkg ? ` · ${r.pkg}` : ''} · {money(r.invoice)}</small>
              </div>
              <span className={`tl-stage s-${r.stage.toLowerCase().replace(/\s/g, '')}`}>{r.stage}</span>
              <div className="tl-acts">
                <button type="button" className="btn sm" onClick={() => { setOpen(open === r.id ? null : r.id); setConfirm(null); setMsg(null); }} aria-expanded={open === r.id}>{open === r.id ? 'Close' : 'Edit'}</button>
                <a className="btn sm" href={`/#listing-${r.id}`}>Open</a>
                <a className="btn sm" href={r.url} target="_blank" rel="noreferrer">Notion</a>
                {r.drive && <a className="btn sm" href={r.drive} target="_blank" rel="noreferrer">Drive</a>}
              </div>
            </div>
            {msg?.id === r.id && <p className={msg.bad ? 'err' : 'ok'} role="status">{msg.text}</p>}

            {open === r.id && (
              <form className="tl-edit" onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget), g = (k: string) => String(f.get(k) || '');
                run(r.id, () => updateListing(r.id, { agency: g('agency'), agent: g('agent'), agentEmail: g('agentEmail'), agentPhone: g('agentPhone'), stage: g('stage'), invoice: g('invoice') }), 'Saved.');
              }}>
                <label className="f">Agency<select name="agency" defaultValue={r.agency}><option value="">No agency</option>{allAgencies.map((a) => <option key={a}>{a}</option>)}</select></label>
                <label className="f">Agent<input name="agent" defaultValue={r.agent} /></label>
                <label className="f">Agent email<input name="agentEmail" type="email" defaultValue={r.agentEmail} /></label>
                <label className="f">Agent mobile<input name="agentPhone" type="tel" defaultValue={r.agentPhone} /></label>
                <label className="f">Stage<select name="stage" defaultValue={r.stage}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label className="f">Invoice total<input name="invoice" inputMode="decimal" defaultValue={r.invoice ?? ''} placeholder="$" /></label>
                <div className="tl-foot">
                  <button className="btn go" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
                  {r.stage === 'Cancelled'
                    ? <button type="button" className="btn" disabled={busy} onClick={() => run(r.id, () => restoreListing(r.id), 'Restored to Booked. Re-book the shoot time in the dashboard if needed.')}>Restore</button>
                    : <button type="button" className="btn" disabled={busy} onClick={() => run(r.id, () => cancelListing(r.id), 'Cancelled. The calendar events are removed.')}>Cancel listing</button>}
                  <button type="button" className="btn danger" disabled={busy} onClick={() => setConfirm(r.id)}>Delete</button>
                </div>
                {confirm === r.id && (
                  <div className="tl-confirm" role="alertdialog" aria-label={`Delete ${r.addr}`}>
                    <p><b>Delete {r.addr}?</b> The listing and its deliverable cards move to Notion&apos;s trash (you can restore them from there for 30 days), its calendar events are removed, and it disappears from the dashboard.</p>
                    {r.drive && <label className="chk"><input type="checkbox" checked={withDrive} onChange={(e) => setWithDrive(e.target.checked)} /> Also move its Drive folder and files to the Drive trash</label>}
                    <div className="tl-foot">
                      <button type="button" className="btn danger solid" disabled={busy} onClick={() => run(r.id, () => deleteListing(r.id, withDrive), 'Deleted.')}>{busy ? 'Deleting…' : 'Delete listing'}</button>
                      <button type="button" className="btn" onClick={() => { setConfirm(null); setWithDrive(false); }}>Keep it</button>
                    </div>
                  </div>
                )}
              </form>
            )}
          </li>
        ))}
        {!list.length && <li className="note" style={{ padding: '16px 0' }}>No listings match.</li>}
      </ul>
    </div>
  );
}
