import { expect, test } from 'vitest';
import type { Folder, PageSummary } from '../../server/src/storage/index.js';
import { docUrl, findTrail, isOnPath, recentPages } from './content';

const intro: PageSummary = {
  kind: 'page',
  slug: 'intro',
  title: 'Introduction',
  path: ['my guides', 'intro'],
  updatedAt: '2026-01-02T12:00:00.000Z',
};

const guides: Folder = {
  kind: 'folder',
  slug: 'my guides',
  title: 'My Guides',
  path: ['my guides'],
  children: [intro],
};

test('encodes each part of a document link', () => {
  const url = docUrl(['my guides', 'C# notes']);
  expect(url).toBe('/docs/my%20guides/C%23%20notes');
});

test('search links encode the heading separately from the page name', () => {
  const url = docUrl(['C# notes'], 'café');
  expect(url).toBe('/docs/C%23%20notes#caf%C3%A9');
});

test('a page title match opens the page without a fragment', () => {
  expect(docUrl(['intro'], '')).toBe('/docs/intro');
});

test('breadcrumbs include the folder and the current page', () => {
  const trail = findTrail([guides], ['my%20guides', 'intro']);
  expect(trail).toEqual([guides, intro]);
});

test('a missing page does not open its parent folder', () => {
  const trail = findTrail([guides], ['my guides', 'missing']);
  expect(trail).toEqual([]);
});

test('recent pages include the folder title', () => {
  const recent = recentPages([guides]);
  expect(recent[0].location).toBe('My Guides');
});

test('the homepage shows the eight newest pages first', () => {
  const pages = [];
  for (let day = 1; day <= 9; day++) {
    const slug = 'note-' + day;
    const updatedAt = new Date(2026, 0, day).toISOString();
    pages.push({ ...intro, slug, path: [slug], updatedAt });
  }

  const recent = recentPages(pages);
  expect(recent).toHaveLength(8);
  expect(recent[0].slug).toBe('note-9');
  expect(recent[7].slug).toBe('note-2');
});

test('opens the folder containing the current page', () => {
  expect(isOnPath('/docs/linux', '/docs/linux/docker/intro')).toBe(true);
});

test('keeps similarly named folders closed', () => {
  expect(isOnPath('/docs/linux', '/docs/linux-tips')).toBe(false);
});
