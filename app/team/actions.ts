'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { requireTeam } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ITEMS } from '@/lib/prices';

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
  revalidatePath(`/team/agencies/${id}`); revalidatePath('/team/agencies');
}

/** Invites someone by email and sets up their profile. Role: agent, agency_admin or team. */
export async function invitePerson(f: FormData) {
  await requireTeam();
  const email = str(f, 'email').toLowerCase(), role = str(f, 'role') || 'agent', agency_id = str(f, 'agency_id') || null;
  if (!email.includes('@')) return;
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') || 'https'}://${h.get('host')}`;
  const admin = supabaseAdmin();
  let userId: string | undefined;
  const inv = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${origin}/auth/callback`, data: { full_name: str(f, 'full_name') } });
  if (inv.data?.user) userId = inv.data.user.id;
  else {
    // Already has an account (e.g. invited before): reuse it.
    const { data: existing } = await admin.from('profiles').select('id').eq('email', email).maybeSingle();
    userId = existing?.id;
    if (!userId) throw new Error(inv.error?.message || 'Could not invite that email.');
  }
  const { error } = await admin.from('profiles').upsert({
    id: userId, email, full_name: str(f, 'full_name') || null, phone: str(f, 'phone') || null,
    role, agency_id: role === 'team' ? null : agency_id,
  });
  if (error) throw new Error(error.message);
  revalidatePath(agency_id ? `/team/agencies/${agency_id}` : '/team/people');
}

export async function removePerson(f: FormData) {
  const me = await requireTeam();
  const id = str(f, 'id'), back = str(f, 'back');
  if (id === me.id) return;   // can't remove yourself
  await supabaseAdmin().auth.admin.deleteUser(id);
  revalidatePath(back || '/team/people');
}
