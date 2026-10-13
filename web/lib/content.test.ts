import { expect, test } from 'vitest';
import type { Folder } from '../../server/src/storage/index.js';
import { docUrl, findItem, isOnPath } from './content';

const guides: Folder = {
  kind: 'folder',
  slug: 'my guides',
  title: 'My Guides',
  path: ['my guides'],
  children: [],
};

test('encodes each part of a document link', () => {
  const url = docUrl(['my guides', 'C# notes']);
  expect(url).toBe('/docs/my%20guides/C%23%20notes');
});

test('finds a folder with spaces in its URL', () => {
  expect(findItem([guides], ['my%20guides'])).toBe(guides);
});

test('a missing page does not open its parent folder', () => {
  const page = findItem([guides], ['my guides', 'missing']);
  expect(page).toBeUndefined();
});

test('opens the folder containing the current page', () => {
  expect(isOnPath('/docs/linux', '/docs/linux/docker/intro')).toBe(true);
});

test('keeps similarly named folders closed', () => {
  expect(isOnPath('/docs/linux', '/docs/linux-tips')).toBe(false);
});
