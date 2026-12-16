import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import SetPasswordForm from './SetPasswordForm';

export const dynamic = 'force-dynamic';

export default async function SetPassword() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/signin');
  const has = !!user.user_metadata?.pw_set;
  return (
    <div className="door door-pw">
      <section className="card tray door-card pw-card">
        <div className="tray-hd">{has ? 'Change password' : 'One last step'}</div>
        <div className="inset">
          <h1>{has ? 'New password' : 'Set a password'}</h1>
          <p className="sub">{has ? 'Pick a new password for ' : 'So next time you just sign in with your email and password, no email link. For '}{user.email}.</p>
          <SetPasswordForm email={user.email || ''} skip={!has} />
        </div>
      </section>
    </div>
  );
}
