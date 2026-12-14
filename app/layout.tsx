import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Carbon Common', description: 'Media, socials and listing campaigns, booked and tracked in one place.' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
