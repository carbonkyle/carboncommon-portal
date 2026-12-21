import { getGoogle, googleGet, googleReady, canEmail } from '@/lib/google';
import { saveGoogleSettings, disconnectGoogle } from './actions';
import SmsTest from './SmsTest';
import MetaCheck from './MetaCheck';
import { metaReady } from '@/lib/meta';
import { smsReady } from '@/lib/sms';

export const dynamic = 'force-dynamic';

const MSG: Record<string, [string, string]> = {
  connected: ['ok', 'Google is connected.'],
  failed: ['err', "Google didn't finish connecting. Try again."],
  norefresh: ['err', 'Google connected without offline access. Remove Carbon Common Portal at myaccount.google.com/permissions, then connect again.'],
  missing: ['err', 'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel first.'],
};

export default async function Settings({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const { google: q } = await searchParams;
  const g = await getGoogle();
  const cals = g?.refresh_token
    ? await googleGet<{ items: { id: string; summary: string; primary?: boolean; accessRole: string }[] }>('https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer')
    : null;
  const msg = q ? MSG[q] : null;
  const mailOn = g?.refresh_token ? await canEmail() : false;
  return (
    <>
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <h2>Google</h2>
        <p className="note" style={{ marginTop: 4 }}>Shoot availability comes from the calendar, new bookings are added to it, and each job gets a folder inside the Drive folder below.</p>
      </div>
      {msg && <p className={msg[0]}>{msg[1]}</p>}
      {!googleReady() ? (
        <p className="note">Waiting on the Google sign-in keys in Vercel (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).</p>
      ) : !g?.refresh_token ? (
        <a className="btn go" href="/api/google/connect" style={{ alignSelf: 'flex-start' }}>Connect Google</a>
      ) : (
        <>
          <p>Connected as <b>{g.account_email}</b></p>
          {mailOn ? <p className="note">Emails to agents are on: booking confirmed, ready to review, ads to approve, ads live and the final report go from this account.</p>
            : <div className="row" style={{ alignItems: 'center', gap: 12 }}><p className="err" style={{ margin: 0 }}>Emails to agents are off until you reconnect Google and allow sending email.</p><a className="btn go" href="/api/google/connect">Reconnect Google</a></div>}
          <form action={saveGoogleSettings} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="f">Calendar for shoots
              <select name="calendarId" defaultValue={g.settings?.calendarId || cals?.items.find((c) => c.primary)?.id || ''}>
                {(cals?.items || []).map((c) => <option key={c.id} value={c.id}>{c.summary}{c.primary ? ' (main)' : ''}</option>)}
              </select>
            </label>
            <label className="f">Drive folder the agency folders live in
              <input name="driveFolder" defaultValue={g.settings?.driveFolderId || ''} placeholder="Paste the folder's link from Drive" />
            </label>
            {g.settings?.driveFolderName && <p className="note">Using the folder “{g.settings.driveFolderName}”.</p>}
            <div className="row">
              <button className="btn go">Save</button>
            </div>
          </form>
          <form action={disconnectGoogle}><button className="btn">Disconnect Google</button></form>
        </>
      )}
    </section>
    <SmsTest ready={smsReady()} from={process.env.SMS_FROM || ''} />
    <MetaCheck ready={metaReady()} />
    </>
  );
}
