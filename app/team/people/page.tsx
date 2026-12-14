import { supabaseAdmin } from '@/lib/supabase/admin';
import { invitePerson, removePerson } from '../actions';

export default async function People() {
  const { data: team } = await supabaseAdmin().from('profiles').select('id, email, full_name, phone').eq('role', 'team').order('full_name');
  return (
    <section className="card">
      <h2>Carbon Common team</h2>
      <p className="note" style={{ margin: '4px 0 12px' }}>Team members see every agency and listing, and can change zones and prices.</p>
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th /></tr></thead>
        <tbody>
          {(team || []).map((p) => (
            <tr key={p.id}>
              <td>{p.full_name || '—'}</td><td>{p.email}</td><td className="muted">{p.phone || '—'}</td>
              <td><form action={removePerson}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="back" value="/team/people" /><button className="btn" style={{ minHeight: 34, padding: '6px 12px', fontSize: 13 }}>Remove</button></form></td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={invitePerson} className="row" style={{ marginTop: 16 }}>
        <input type="hidden" name="role" value="team" />
        <label className="f" style={{ flex: 2, minWidth: 160 }}>Name<input name="full_name" required /></label>
        <label className="f" style={{ flex: 2, minWidth: 200 }}>Email<input name="email" type="email" required /></label>
        <label className="f" style={{ flex: 1, minWidth: 140 }}>Mobile<input name="phone" type="tel" /></label>
        <button className="btn go">Invite to the team</button>
      </form>
    </section>
  );
}
