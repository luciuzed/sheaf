import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { cache } from 'react';
import type { Heading } from '../../server/src/markdown/renderer.js';
import type { PageSummary, TreeItem } from '../../server/src/storage/index.js';

type Library = { items: TreeItem[]; readOnly: boolean };
type Page = PageSummary & {
  html: string;
  markdown: string;
  body: string;
  headings: Heading[];
};

async function get<T>(path: string): Promise<T> {
  const port = process.env.PORT ?? '8080';
  const host = process.env.SHEAF_HOST ?? '127.0.0.1';
  const address = host === '0.0.0.0' ? '127.0.0.1' : host;
  const session = await cookies();
  const response = await fetch(`http://${address}:${port}/api/${path}`, {
    cache: 'no-store',
    headers: { cookie: session.toString() },
  });

  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Could not load the library.');
  return response.json();
}

export const getLibrary = cache(() => get<Library>('tree'));

export function getGuide() {
  return get<{ text: string; html: string; headings: Heading[] }>('guide');
}

export function getPage(path: string[]) {
  return get<Page>('pages/' + path.map(encodeURIComponent).join('/'));
}
