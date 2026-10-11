import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';

export const metadata = {
  title: { default: 'Sheaf', template: '%s - Sheaf' },
  description: 'Personal documentation',
};

export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link className="site-title" href="/">
            <BookOpen size={24} aria-hidden />
            Sheaf
          </Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
