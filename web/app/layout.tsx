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

// Apply the saved colors before the browser paints the page.
const initialTheme = `(() => {
  const data = document.documentElement.dataset;
  data.theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  data.followSystem = 'true';
  try {
    const theme = localStorage.getItem('sheaf-theme');
    if (theme === 'light' || theme === 'dark') {
      data.theme = theme;
      delete data.followSystem;
    }
    if (localStorage.getItem('sheaf-palette') === 'mono') data.palette = 'mono';
    const accent = localStorage.getItem('sheaf-accent');
    if (accent) data.accent = accent;
  } catch {}
})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { items, readOnly } = await getLibrary();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initialTheme }} />
      </head>
      <body>
        <Shell items={items} readOnly={readOnly}>{children}</Shell>
      </body>
    </html>
  );
}
