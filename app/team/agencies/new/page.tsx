import { supabaseAdmin } from '@/lib/supabase/admin';
import { ITEMS, ZONES } from '@/lib/prices';
import { allJobs } from '@/lib/notion';
import SetupWizard from './SetupWizard';

export default async function NewAgency() {
  const [{ data: agencies }, jobs] = await Promise.all([
    supabaseAdmin().from('agencies').select('*'),
    allJobs().catch(() => []),
  ]);
  const taken = new Set((agencies || []).map((a) => String((a.details as { notion?: string } | null)?.notion || a.name).toLowerCase()));
  // agency names already on Notion listings that nobody is set up for yet, with how many listings each has
  const counts = new Map<string, number>();
  for (const j of jobs) if (j.agency) counts.set(j.agency, (counts.get(j.agency) || 0) + 1);
  const notion = [...counts].filter(([n]) => !taken.has(n.toLowerCase())).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  const items = ITEMS.map((it) => ({ id: it.id, name: it.name, group: it.group, unit: it.unit || '', price: Array.isArray(it.price) ? it.price : [it.price, it.price, it.price] as [number, number, number] }));
  return <SetupWizard items={items} zones={[...ZONES]} notion={notion} existing={(agencies || []).map((a) => a.name)} />;
}
