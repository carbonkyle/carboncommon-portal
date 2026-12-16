import { supabaseAdmin } from '@/lib/supabase/admin';
import { notionReady, allJobs, type TeamJob } from '@/lib/notion';
import ListingsTable from './ListingsTable';

export default async function Listings() {
  if (!notionReady()) return <section className="card"><h2>Listings</h2><p className="note">Add NOTION_TOKEN in Vercel first.</p></section>;
  let jobs: TeamJob[] = [], error = '';
  try { jobs = await allJobs(); } catch (e) { console.error(e); error = 'Could not load listings from Notion. Refresh to try again.'; }
  const { data: agencies } = await supabaseAdmin().from('agencies').select('name').order('name');
  const rows = jobs.map((j) => ({
    id: j.id, addr: j.addr, sub: j.sub, agency: j.agency, agent: j.agent, agentEmail: j.agentEmail, agentPhone: j.agentPhone,
    stage: j.stage, pkg: j.pkg, shoot: j.shoot?.start || null, invoice: j.invoice, drive: j.drive, url: j.url, created: j.created,
  }));
  return (
    <section className="card">
      <h2>Listings</h2>
      <p className="note" style={{ margin: '4px 0 14px' }}>Every agency&apos;s listings, cancelled ones included. Edit who it&apos;s for, its stage and invoice total, or cancel or delete it. To move a shoot, open it in the dashboard.</p>
      {error ? <p className="err">{error}</p> : <ListingsTable rows={rows} agencies={(agencies || []).map((a) => a.name)} />}
    </section>
  );
}
