'use server';
import { revalidatePath } from 'next/cache';
import { requireTeam } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getGoogle, googleGet } from '@/lib/google';

export async function saveGoogleSettings(f: FormData) {
  await requireTeam();
  const g = await getGoogle();
  if (!g) return;
  const calendarId = String(f.get('calendarId') || '');
  // Accept a Drive folder link or a bare id.
  const raw = String(f.get('driveFolder') || '').trim();
  const driveFolderId = raw.match(/folders\/([\w-]+)/)?.[1] || raw.match(/[?&]id=([\w-]+)/)?.[1] || raw;
  let driveFolderName = g.settings?.driveFolderName;
  if (driveFolderId && driveFolderId !== g.settings?.driveFolderId) {
    const meta = await googleGet<{ name: string; mimeType: string }>(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFolderId)}?fields=name,mimeType&supportsAllDrives=true`);
    driveFolderName = meta?.mimeType === 'application/vnd.google-apps.folder' ? meta.name : undefined;
    if (!driveFolderName) throw new Error("That Drive folder couldn't be opened with the connected account.");
  }
  await supabaseAdmin().from('integrations').update({
    settings: { ...g.settings, calendarId: calendarId || undefined, driveFolderId: driveFolderId || undefined, driveFolderName },
    updated_at: new Date().toISOString(),
  }).eq('provider', 'google');
  revalidatePath('/team/settings');
}

export async function disconnectGoogle() {
  await requireTeam();
  await supabaseAdmin().from('integrations').delete().eq('provider', 'google');
  revalidatePath('/team/settings');
}
