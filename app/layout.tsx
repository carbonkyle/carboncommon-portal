import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Carbon Common', description: 'Media, socials and listing campaigns, booked and tracked in one place.', icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/favicon.png', type: 'image/png', sizes: '64x64' }] } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
