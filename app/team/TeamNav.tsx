'use client';
import { usePathname } from 'next/navigation';

const LINKS = [['/team/listings', 'Listings'], ['/team/agencies', 'Agencies'], ['/team/people', 'Team'], ['/team/settings', 'Settings'], ['/team/board', 'Growth board'], ['/team/board#prospecting', 'Prospecting'], ['/', 'Dashboard']];

export default function TeamNav() {
  const path = usePathname();
  return (
    <nav className="team-nav">
      {LINKS.map(([href, label]) => <a key={href} href={href} aria-current={href !== '/' && path.startsWith(href) ? 'page' : undefined}>{label}</a>)}
      <a href="/auth/signout">Sign out</a>
    </nav>
  );
}
