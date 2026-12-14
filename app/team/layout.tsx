import { requireTeam } from '@/lib/session';
import Script from 'next/script';
import TeamNav from './TeamNav';

export const dynamic = 'force-dynamic';

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const me = await requireTeam();
  return (
    <div className="team">
      <div className="team-top">
        <div><p className="note">Carbon Common team · {me.name}</p><h1>Back end</h1></div>
        <TeamNav />
      </div>
      {children}
      <Script src="/addr.js" strategy="afterInteractive" />
    </div>
  );
}
