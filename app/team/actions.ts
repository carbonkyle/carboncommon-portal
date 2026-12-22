'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { requireTeam } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ITEMS, type ItemId } from '@/lib/prices';
import { inviteOne, saveDetails, type AgencyDetails, type Person } from '@/lib/agency';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function createAgency(f: FormData) {
  await requireTeam();
  const name = str(f, 'name');
  if (!name) return;
  const { data, error } = await supabaseAdmin().from('agencies')
    .insert({ name, office_address: str(f, 'office_address') || null, zone: Number(str(f, 'zone')) || 0 }).select('id').single();
  if (error) throw new Error(error.message);
  redirect(`/team/agencies/${data.id}`);
}

export async function saveAgency(f: FormData) {
  await requireTeam();
  const id = str(f, 'id');
  const rates: Record<string, number> = {};
  for (const it of ITEMS) {
    const v = str(f, `rate_${it.id}`).replace(/[$,\s]/g, '');
    if (v !== '' && !Number.isNaN(Number(v))) rates[it.id] = Math.round(Number(v));
  }
  const { error } = await supabaseAdmin().from('agencies').update({
    name: str(f, 'name'), office_address: str(f, 'office_address') || null, zone: Number(str(f, 'zone')) || 0, rates,
  }).eq('id', id);
  if (error) throw new Error(error.message);
  if (f.has('d_notion')) {
    const { data: cur } = await supabaseAdmin().from('agencies').select('*').eq('id', id).maybeSingle();
    const det = ((cur?.details || {}) as AgencyDetails);
    const keys = ['notion', 'phone', 'contact', 'contactEmail', 'accountsEmail', 'abn', 'xero', 'fbPage', 'adAccount', 'notes'] as const;
    for (const k of keys) det[k] = str(f, `d_${k}`) || undefined;
    await saveDetails(id, det);
  }
  revalidatePath(`/team/agencies/${id}`); revalidatePath('/team/agencies');
}

/** Adds someone to the agency's waiting list without emailing them. "Send invite" on the agency page sends it later. */
export async function addPending(f: FormData) {
  await requireTeam();
  const id = str(f, 'agency_id'), email = str(f, 'email').toLowerCase();
  if (!id || !email.includes('@')) return;
  const { data: cur } = await supabaseAdmin().from('agencies').select('*').eq('id', id).maybeSingle();
  if (!cur) return;
  const det = ((cur.details || {}) as AgencyDetails);
  const role = (str(f, 'role') === 'agency_admin' ? 'agency_admin' : 'agent') as Person['role'];
  det.pending = [...(det.pending || []).filter((p) => p.email.toLowerCase() !== email), { full_name: str(f, 'full_name'), email, phone: str(f, 'phone') || undefined, role }];
  if (!(await saveDetails(id, det))) throw new Error('Run supabase/migrations/0003_agency_details.sql first.');
  revalidatePath(`/team/agencies/${id}`);
}

/** One agent's own prices (beat the agency's). Blank = use the agency's. Saved in details.agentRates by email. */
export async function saveAgentPrices(f: FormData) {
  await requireTeam();
  const id = str(f, 'id'), email = str(f, 'email').toLowerCase();
  if (!email.includes('@')) return;
  const rates: Record<string, number> = {};
  for (const it of ITEMS) {
    const v = str(f, `rate_${it.id}`).replace(/[$,\s]/g, '');
    if (v !== '' && !Number.isNaN(Number(v))) rates[it.id] = Math.round(Number(v));
  }
  const { data: cur } = await supabaseAdmin().from('agencies').select('*').eq('id', id).maybeSingle();
  if (!cur) return;
  const det = ((cur.details || {}) as AgencyDetails), all = { ...(det.agentRates || {}) };
  if (Object.keys(rates).length) all[email] = rates; else delete all[email];
  det.agentRates = all;
  await saveDetails(id, det);
  revalidatePath(`/team/agencies/${id}`);
}

async function originOf() {
  const h = await headers();
  return `${h.get('x-forwarded-proto') || 'https'}://${h.get('host')}`;
}

/** Invites someone by email and sets up their profile. Role: agent, agency_admin or team. */
export async function invitePerson(f: FormData) {
  await requireTeam();
  const role = str(f, 'role') || 'agent', agency_id = str(f, 'agency_id') || null;
  if (!str(f, 'email').includes('@')) return;
  await inviteOne({ full_name: str(f, 'full_name'), email: str(f, 'email'), phone: str(f, 'phone'), role: role as Person['role'], agency_id }, await originOf());
  revalidatePath(agency_id ? `/team/agencies/${agency_id}` : '/team/people');
}

export type SetupInput = {
  name: string; office_address: string; zone: number; rates: Partial<Record<ItemId, number>>;
  details: AgencyDetails; people: Person[]; inviteNow: boolean;
};

/** The agency setup wizard: creates the agency with its prices and details, then invites (or holds) its agents. */
export async function setupAgency(d: SetupInput): Promise<{ ok: boolean; id?: string; error?: string; invited?: number; failed?: string[]; held?: boolean }> {
  await requireTeam();
  const name = d.name.trim();
  if (!name) return { ok: false, error: 'Give the agency a name.' };
  const rates: Record<string, number> = {};
  for (const it of ITEMS) { const v = d.rates[it.id]; if (typeof v === 'number' && v >= 0 && Number.isFinite(v)) rates[it.id] = Math.round(v); }
  const admin = supabaseAdmin();
  const { data: dup } = await admin.from('agencies').select('id').ilike('name', name).maybeSingle();
  if (dup) return { ok: false, error: `${name} is already set up. Open it from Agencies to change it.` };
  const { data, error } = await admin.from('agencies')
    .insert({ name, office_address: d.office_address.trim() || null, zone: Math.min(2, Math.max(0, d.zone | 0)), rates }).select('id').single();
  if (error) return { ok: false, error: error.message };
  const people = d.people.filter((p) => p.email.trim());
  const failed: string[] = []; let invited = 0;
  const origin = await originOf();
  if (d.inviteNow) {
    for (const p of people) {
      try { await inviteOne({ ...p, agency_id: data.id }, origin); invited++; } catch (e) { failed.push(`${p.full_name || p.email}: ${(e as Error).message}`); }
    }
  }
  const held = !d.inviteNow ? people : people.filter((p) => failed.some((f) => f.startsWith(p.full_name || p.email)));
  const saved = await saveDetails(data.id, { ...d.details, notion: d.details.notion?.trim() || name, pending: held, setupAt: new Date().toISOString() });
  if (!saved && held.length) {
    // without the details column we can't hold anyone back, so invite them now
    for (const p of held) { try { await inviteOne({ ...p, agency_id: data.id }, origin); invited++; } catch (e) { failed.push(`${p.full_name || p.email}: ${(e as Error).message}`); } }
  }
  revalidatePath('/team/agencies');
  return { ok: true, id: data.id, invited, failed, held: !saved };
}

/** Sends invites to agents held back during setup (one by email, or all). */
export async function sendPending(f: FormData) {
  await requireTeam();
  const id = str(f, 'id'), only = str(f, 'email').toLowerCase();
  const admin = supabaseAdmin();
  const { data: a } = await admin.from('agencies').select('details').eq('id', id).maybeSingle();
  const det = ((a?.details || {}) as AgencyDetails), list = det.pending || [];
  const origin = await originOf(), left: Person[] = [];
  for (const p of list) {
    if (only && p.email.toLowerCase() !== only) { left.push(p); continue; }
    try { await inviteOne({ ...p, agency_id: id }, origin); } catch { left.push(p); }
  }
  await saveDetails(id, { ...det, pending: left });
  revalidatePath(`/team/agencies/${id}`);
}

export async function dropPending(f: FormData) {
  await requireTeam();
  const id = str(f, 'id'), email = str(f, 'email').toLowerCase();
  const { data: a } = await supabaseAdmin().from('agencies').select('details').eq('id', id).maybeSingle();
  const det = ((a?.details || {}) as AgencyDetails);
  await saveDetails(id, { ...det, pending: (det.pending || []).filter((p) => p.email.toLowerCase() !== email) });
  revalidatePath(`/team/agencies/${id}`);
}

export async function removePerson(f: FormData) {
  const me = await requireTeam();
  const id = str(f, 'id'), back = str(f, 'back');
  if (id === me.id) return;   // can't remove yourself
  await supabaseAdmin().auth.admin.deleteUser(id);
  revalidatePath(back || '/team/people');
}
