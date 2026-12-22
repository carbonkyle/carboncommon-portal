import 'server-only';
import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server';
import { supabaseAdmin } from './supabase/admin';

export type Role = 'agent' | 'agency_admin' | 'team';
export type Me = {
  id: string; email: string; name: string; phone: string | null; role: Role;
  agency: { id: string; name: string; notion: string; zone: number; rates: Record<string, number>; agentRates: Record<string, Record<string, number>> } | null;   // notion = the agency name on Notion listings
};

/** The signed-in person with their profile and agency, or null. */
export async function getMe(): Promise<Me | null> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const admin = supabaseAdmin();
  const { data: p } = await admin.from('profiles').select('full_name, phone, role, agency_id').eq('id', user.id).maybeSingle();
  if (!p) return null;   // signed in but never invited: no access
  let agency: Me['agency'] = null;
  if (p.agency_id) {
    const { data: a } = await admin.from('agencies').select('*').eq('id', p.agency_id).maybeSingle();
    if (a) agency = { id: a.id, name: a.name, notion: ((a.details as { notion?: string } | null)?.notion || a.name).trim(), zone: a.zone, rates: (a.rates || {}) as Record<string, number>, agentRates: ((a.details as { agentRates?: Record<string, Record<string, number>> } | null)?.agentRates || {}) };
  }
  return { id: user.id, email: user.email || '', name: p.full_name || user.email || '', phone: p.phone, role: p.role as Role, agency };
}

export async function requireTeam(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect('/signin');
  if (me.role !== 'team') redirect('/');
  return me;
}
