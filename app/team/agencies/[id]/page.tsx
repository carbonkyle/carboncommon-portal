import { notFound } from 'next/navigation';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ITEMS, ZONES, listPrice } from '@/lib/prices';
import { saveAgency, invitePerson, removePerson, sendPending, dropPending, saveAgentPrices, addPending } from '../../actions';
import type { AgencyDetails } from '@/lib/agency';

const ROLE: Record<string, string> = { agent: 'Agent', agency_admin: 'Agency admin', team: 'Carbon Common' };
const money = (n: number) => '$' + n.toLocaleString('en-AU');

export default async function Agency({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const admin = supabaseAdmin();
  const [{ data: a }, { data: people }] = await Promise.all([
    admin.from('agencies').select('*').eq('id', id).maybeSingle(),
    admin.from('profiles').select('id, email, full_name, phone, role').eq('agency_id', id).order('full_name'),
  ]);
  if (!a) notFound();
  const rates = (a.rates || {}) as Record<string, number>;
  const hasDetails = 'details' in a, det = (a.details || {}) as AgencyDetails, pending = det.pending || [];
  const agentRates = det.agentRates || {};
  const everyone = [...(people || []).filter((p) => p.role !== 'team').map((p) => ({ name: p.full_name || p.email, email: String(p.email).toLowerCase() })), ...pending.map((p) => ({ name: p.full_name || p.email, email: p.email.toLowerCase() }))];
  const agencyPrice = (id: string) => rates[id] ?? listPrice(id as never, a.zone);
  const failed = (sp.failed || '').split('\n').filter(Boolean);
  const field = (k: keyof AgencyDetails, label: string, ph = '', type = 'text') => <label className="f">{label}<input name={`d_${k}`} type={type} defaultValue={String(det[k] ?? '')} placeholder={ph} /></label>;
  return (
    <>
      <p><a href="/team/agencies" className="muted">← Agencies</a></p>
      {sp.setup && (
        <section className="card su-done">
          <h2>{a.name} is set up</h2>
          <p className="note">{Number(sp.invited) ? `${sp.invited} invite${sp.invited === '1' ? '' : 's'} sent. ` : ''}{pending.length ? `${pending.length} waiting below until you send their invites. ` : ''}Their appraisal document is ready in their portal.</p>
          {!!failed.length && <p className="err">Some invites didn’t go: {failed.join('; ')}</p>}
          {sp.nocol && <p className="err">The extra details (contacts, billing, Meta) couldn’t be saved yet: run supabase/migrations/0003_agency_details.sql in Supabase, then add them below.</p>}
        </section>
      )}
      <section className="card su-doc">
        <div><h2>Appraisal document</h2><p className="note">The Listing Marketing Guide with {a.name}’s prices. Their agents get it under Appraisal document in the portal.</p></div>
        <div className="row"><a className="btn go" href={`/api/appraisal?agency=${a.id}`}>Download PDF</a><a className="btn" href={`/api/appraisal?agency=${a.id}&view=1`} target="_blank" rel="noopener">Open it</a></div>
      </section>
      <form action={saveAgency} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <input type="hidden" name="id" value={a.id} />
        <h2>{a.name}</h2>
        <div className="grid2">
          <label className="f">Name<input name="name" defaultValue={a.name} required /></label>
          <label className="f">Office address<input name="office_address" data-addr="full" autoComplete="off" defaultValue={a.office_address || ''} /></label>
          <label className="f">Price list<select name="zone" defaultValue={String(a.zone)}>{ZONES.map((z, i) => <option key={z} value={i}>{z}</option>)}</select></label>
          {hasDetails && field('notion', 'Name on Notion listings', a.name)}
        </div>
        {hasDetails ? (<>
          <div className="grid2">
            {field('phone', 'Office phone', '', 'tel')}{field('contact', 'Main contact')}{field('contactEmail', 'Main contact email', '', 'email')}
            {field('accountsEmail', 'Accounts email', '', 'email')}{field('abn', 'ABN')}{field('xero', 'Xero contact name', a.name)}
            {field('fbPage', 'Facebook Page')}{field('adAccount', 'Meta ad account ID')}
          </div>
          <label className="f">Notes<textarea name="d_notes" defaultValue={det.notes || ''} rows={3} /></label>
        </>) : <p className="note">To keep contacts, billing and Meta details here, run supabase/migrations/0003_agency_details.sql in Supabase once.</p>}
        <div>
          <p className="note" style={{ marginBottom: 6 }}>Leave a set price blank to use the price list. A set price replaces it for everyone at this agency.</p>
          <table>
            <thead><tr><th>Item</th><th>Price list ({ZONES[a.zone]})</th><th>Set price for this agency</th></tr></thead>
            <tbody>
              {ITEMS.map((it) => (
                <tr key={it.id}>
                  <td>{it.name}<span className="muted">{it.unit ? ` (${it.unit})` : ''}{it.teamOnly ? ' (booked by us)' : ''}</span> <span className="tag">{it.group}</span></td>
                  <td className="muted">{money(listPrice(it.id, a.zone))}</td>
                  <td style={{ maxWidth: 180 }}><input name={`rate_${it.id}`} inputMode="numeric" defaultValue={rates[it.id] ?? ''} placeholder="Price list" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn go" style={{ alignSelf: 'flex-start' }}>Save</button>
      </form>

      {hasDetails && !!everyone.length && (
        <section className="card">
          <h2>Agent prices</h2>
          <p className="note" style={{ margin: '4px 0 12px' }}>For a deal with one agent. Their own price replaces the agency’s for their bookings, their portal and their appraisal document. Leave an item blank to use the agency’s price.</p>
          {everyone.map((p) => {
            const own = agentRates[p.email] || {}, n = Object.keys(own).length;
            return (
              <details key={p.email} className="ag-pr" open={sp.agent === p.email}>
                <summary><b>{p.name}</b> <span className="muted">{n ? ITEMS.filter((it) => own[it.id] != null).map((it) => `${it.name} ${money(own[it.id])}`).join(' · ') : 'Agency prices'}</span></summary>
                <form action={saveAgentPrices} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
                  <input type="hidden" name="id" value={a.id} /><input type="hidden" name="email" value={p.email} />
                  <table>
                    <thead><tr><th>Item</th><th>Agency price</th><th>{p.name.split(' ')[0]}’s price</th></tr></thead>
                    <tbody>{ITEMS.map((it) => (
                      <tr key={it.id}><td>{it.name}{it.teamOnly ? <span className="muted"> (booked by us)</span> : null}</td><td className="muted">{money(agencyPrice(it.id))}</td>
                        <td style={{ maxWidth: 180 }}><input name={`rate_${it.id}`} inputMode="numeric" defaultValue={own[it.id] ?? ''} placeholder="Agency price" aria-label={`${p.name}'s price for ${it.name}`} /></td></tr>
                    ))}</tbody>
                  </table>
                  <button className="btn go" style={{ alignSelf: 'flex-start' }}>Save {p.name.split(' ')[0]}’s prices</button>
                </form>
              </details>
            );
          })}
        </section>
      )}

      <section className="card">
        <h2>People</h2>
        <table style={{ marginTop: 8 }}>
          <thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th>Role</th><th /></tr></thead>
          <tbody>
            {(people || []).map((p) => (
              <tr key={p.id}>
                <td>{p.full_name || '—'}</td><td>{p.email}</td><td className="muted">{p.phone || '—'}</td><td>{ROLE[p.role]}</td>
                <td><form action={removePerson}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="back" value={`/team/agencies/${a.id}`} /><button className="btn" style={{ minHeight: 34, padding: '6px 12px', fontSize: 13 }}>Remove</button></form></td>
              </tr>
            ))}
            {!people?.length && <tr><td colSpan={5} className="muted">No one yet.</td></tr>}
          </tbody>
        </table>
        {!!pending.length && (
          <div className="su-pend">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><p><b>Waiting to be invited</b> <span className="muted">({pending.length})</span></p>
              <form action={sendPending}><input type="hidden" name="id" value={a.id} /><button className="btn go">Send all invites</button></form></div>
            <table><tbody>{pending.map((p) => (
              <tr key={p.email}><td>{p.full_name}</td><td>{p.email}</td><td className="muted">{p.phone || '—'}</td><td>{ROLE[p.role]}</td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  <form action={sendPending} style={{ display: 'inline' }}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="email" value={p.email} /><button className="btn" style={{ minHeight: 34, padding: '6px 12px', fontSize: 13 }}>Send invite</button></form>{' '}
                  <form action={dropPending} style={{ display: 'inline' }}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="email" value={p.email} /><button className="btn" style={{ minHeight: 34, padding: '6px 12px', fontSize: 13 }}>Remove</button></form>
                </td></tr>
            ))}</tbody></table>
          </div>
        )}
        <form action={invitePerson} className="row" style={{ marginTop: 16 }}>
          <input type="hidden" name="agency_id" value={a.id} />
          <label className="f" style={{ flex: 2, minWidth: 160 }}>Name<input name="full_name" placeholder="Sam Whitlock" required /></label>
          <label className="f" style={{ flex: 2, minWidth: 200 }}>Email<input name="email" type="email" placeholder="sam@agency.com.au" required /></label>
          <label className="f" style={{ flex: 1, minWidth: 140 }}>Mobile<input name="phone" type="tel" placeholder="0412 345 678" /></label>
          <label className="f" style={{ flex: 1, minWidth: 140 }}>Role<select name="role" defaultValue="agent"><option value="agent">Agent</option><option value="agency_admin">Agency admin</option></select></label>
          <div className="row" style={{ gap: 8 }}>
            {hasDetails && <button className="btn" formAction={addPending}>Add, invite later</button>}
            <button className="btn go">Send invite</button>
          </div>
        </form>
        <p className="note" style={{ marginTop: 8 }}>Send invite emails them a link that signs them in. Add, invite later keeps them on a waiting list here until you send it. Agents see their own listings; agency admins see everyone's at this agency.</p>
      </section>
    </>
  );
}
