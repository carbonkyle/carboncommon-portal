import { supabaseAdmin } from '@/lib/supabase/admin';
import { ZONES } from '@/lib/prices';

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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2>Agencies</h2>
          <a className="btn go" href="/team/agencies/new">+ Set up an agency</a>
        </div>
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
            {!agencies?.length && <tr><td colSpan={5} className="muted">No agencies yet. Set up the first one.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
