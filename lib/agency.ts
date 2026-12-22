import 'server-only';
import { supabaseAdmin } from './supabase/admin';

/** Everything we keep about an agency beyond its name, address and prices. Stored in agencies.details (jsonb). */
export type AgencyDetails = {
  notion?: string;          // the agency name exactly as it appears on Notion listings (defaults to the agency name)
  phone?: string;           // office phone
  contact?: string;         // main contact (principal or office manager)
  contactEmail?: string;
  accountsEmail?: string;   // where invoices go
  abn?: string;
  xero?: string;            // Xero contact name
  fbPage?: string;          // Facebook Page link
  adAccount?: string;       // Meta ad account id
  notes?: string;
  agentRates?: Record<string, Record<string, number>>;   // per-agent prices, keyed by lower-case email; beat the agency's
  pending?: Person[];       // agents added but not yet invited
  setupAt?: string;
};
export type Person = { full_name: string; email: string; phone?: string; role: 'agent' | 'agency_admin' };

/** Saves details; returns false if the details column hasn't been added yet (migration 0003). */
export async function saveDetails(id: string, details: AgencyDetails): Promise<boolean> {
  const { error } = await supabaseAdmin().from('agencies').update({ details }).eq('id', id);
  if (error && /details/.test(error.message)) return false;
  if (error) throw new Error(error.message);
  return true;
}

/** Sends one invite email and creates or updates their profile. */
export async function inviteOne(p: Omit<Person, 'role'> & { agency_id: string | null; role: string }, origin: string) {
  const email = p.email.trim().toLowerCase();
  if (!email.includes('@')) throw new Error(`${p.email || 'A blank email'} is not an email address.`);
  const admin = supabaseAdmin();
  let userId: string | undefined;
  const inv = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${origin}/auth/callback`, data: { full_name: p.full_name } });
  if (inv.data?.user) userId = inv.data.user.id;
  else {
    const { data: existing } = await admin.from('profiles').select('id').eq('email', email).maybeSingle();
    userId = existing?.id;
    if (!userId) throw new Error(inv.error?.message || `Could not invite ${email}.`);
  }
  const { error } = await admin.from('profiles').upsert({
    id: userId, email, full_name: p.full_name?.trim() || null, phone: p.phone?.trim() || null,
    role: p.role, agency_id: p.role === 'team' ? null : p.agency_id,
  });
  if (error) throw new Error(error.message);
}
