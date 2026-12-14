import { notFound } from 'next/navigation';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ITEMS, ZONES, listPrice } from '@/lib/prices';
import { saveAgency, invitePerson, removePerson } from '../../actions';

const ROLE: Record<string, string> = { agent: 'Agent', agency_admin: 'Agency admin', team: 'Carbon Common' };
const money = (n: number) => '$' + n.toLocaleString('en-AU');

export default async function Agency({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = supabaseAdmin();
  const [{ data: a }, { data: people }] = await Promise.all([
    admin.from('agencies').select('*').eq('id', id).maybeSingle(),
    admin.from('profiles').select('id, email, full_name, phone, role').eq('agency_id', id).order('full_name'),
  ]);
  if (!a) notFound();
  const rates = (a.rates || {}) as Record<string, number>;
  return (
    <>
      <p><a href="/team/agencies" className="muted">← Agencies</a></p>
      <form action={saveAgency} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <input type="hidden" name="id" value={a.id} />
        <h2>{a.name}</h2>
        <div className="grid2">
          <label className="f">Name<input name="name" defaultValue={a.name} required /></label>
          <label className="f">Office address<input name="office_address" data-addr="full" autoComplete="off" defaultValue={a.office_address || ''} /></label>
          <label className="f">Price list<select name="zone" defaultValue={String(a.zone)}>{ZONES.map((z, i) => <option key={z} value={i}>{z}</option>)}</select></label>
        </div>
        <div>
          <p className="note" style={{ marginBottom: 6 }}>Leave a set price blank to use the price list. A set price replaces it for everyone at this agency.</p>
          <table>
            <thead><tr><th>Item</th><th>Price list ({ZONES[a.zone]})</th><th>Set price for this agency</th></tr></thead>
            <tbody>
              {ITEMS.map((it) => (
                <tr key={it.id}>
                  <td>{it.name}<span className="muted">{it.unit ? ` (${it.unit})` : ''}</span> <span className="tag">{it.group}</span></td>
                  <td className="muted">{money(listPrice(it.id, a.zone))}</td>
                  <td style={{ maxWidth: 180 }}><input name={`rate_${it.id}`} inputMode="numeric" defaultValue={rates[it.id] ?? ''} placeholder="Price list" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn go" style={{ alignSelf: 'flex-start' }}>Save</button>
      </form>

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
        <form action={invitePerson} className="row" style={{ marginTop: 16 }}>
          <input type="hidden" name="agency_id" value={a.id} />
          <label className="f" style={{ flex: 2, minWidth: 160 }}>Name<input name="full_name" placeholder="Sam Whitlock" required /></label>
          <label className="f" style={{ flex: 2, minWidth: 200 }}>Email<input name="email" type="email" placeholder="sam@agency.com.au" required /></label>
          <label className="f" style={{ flex: 1, minWidth: 140 }}>Mobile<input name="phone" type="tel" placeholder="0412 345 678" /></label>
          <label className="f" style={{ flex: 1, minWidth: 140 }}>Role<select name="role" defaultValue="agent"><option value="agent">Agent</option><option value="agency_admin">Agency admin</option></select></label>
          <button className="btn go">Send invite</button>
        </form>
        <p className="note" style={{ marginTop: 8 }}>They get an email with a link that signs them in. Agents see their own listings; agency admins see everyone's at this agency.</p>
      </section>
    </>
  );
}
