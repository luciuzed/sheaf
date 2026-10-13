import type { ReactNode } from 'react';
import { Shell } from '../components/shell';
import { getLibrary } from '../lib/server-api';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';

export const metadata = {
  title: { default: 'Sheaf', template: '%s - Sheaf' },
  description: 'Personal documentation',
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { items } = await getLibrary();

  return (
    <html lang="en">
      <body>
        <Shell items={items}>{children}</Shell>
      </body>
    </html>
  );
}
