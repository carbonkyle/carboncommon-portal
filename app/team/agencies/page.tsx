import { supabaseAdmin } from '@/lib/supabase/admin';
import { ZONES } from '@/lib/prices';
import { createAgency } from '../actions';

export default async function Agencies() {
  const admin = supabaseAdmin();
  const [{ data: agencies }, { data: people }] = await Promise.all([
    admin.from('agencies').select('id, name, office_address, zone, rates').order('name'),
    admin.from('profiles').select('agency_id'),
  ]);
  const count = (id: string) => (people || []).filter((p) => p.agency_id === id).length;
  return (
    <>
      <section className="card">
        <h2>Agencies</h2>
        <p className="note" style={{ margin: '4px 0 12px' }}>Each agency's zone and any set prices decide what its agents pay. Agents never see the zone.</p>
        <table>
          <thead><tr><th>Agency</th><th>Office</th><th>Price list</th><th>Set prices</th><th>People</th></tr></thead>
          <tbody>
            {(agencies || []).map((a) => (
              <tr key={a.id}>
                <td><a href={`/team/agencies/${a.id}`}>{a.name}</a></td>
                <td className="muted">{a.office_address || '—'}</td>
                <td>{ZONES[a.zone] ?? 'Zone 1'}</td>
                <td>{Object.keys(a.rates || {}).length || '—'}</td>
                <td>{count(a.id)}</td>
              </tr>
            ))}
            {!agencies?.length && <tr><td colSpan={5} className="muted">No agencies yet. Add LJ Hooker Double Bay below.</td></tr>}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2>Add an agency</h2>
        <form action={createAgency} className="row" style={{ marginTop: 12 }}>
          <label className="f" style={{ flex: 2, minWidth: 200 }}>Name<input name="name" placeholder="LJ Hooker Double Bay" required /></label>
          <label className="f" style={{ flex: 2, minWidth: 200 }}>Office address<input name="office_address" data-addr="full" autoComplete="off" placeholder="Shop 1, 2 Knox Street, Double Bay" /></label>
          <label className="f" style={{ flex: 1, minWidth: 140 }}>Price list<select name="zone" defaultValue="0">{ZONES.map((z, i) => <option key={z} value={i}>{z}</option>)}</select></label>
          <button className="btn go">Add agency</button>
        </form>
      </section>
    </>
  );
}
