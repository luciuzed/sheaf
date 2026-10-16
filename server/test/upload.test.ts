import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

type Page = {
  key: string;
  body: string | Uint8Array;
  decision?: 'keep' | 'replace';
};

async function setup() {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'guides');
  await mkdir(folder);

  async function upload(files: Page[], checkOnly = false) {
    const form = new FormData();
    const pages = files.map(({ key, decision }) => ({ key, decision }));
    form.append('submission', JSON.stringify({ directory: ['guides'], pages, checkOnly }));
    for (const file of files) form.append('file', new Blob([file.body]), file.key);

    const request = new Request('http://localhost', { method: 'POST', body: form });
    return app.inject({
      method: 'POST',
      url: '/api/pages',
      headers: { 'X-Sheaf': '1', 'content-type': request.headers.get('content-type')! },
      payload: Buffer.from(await request.arrayBuffer()),
    });
  }

  return { folder, upload };
}

test('checking files suggests titles without writing anything', async () => {
  const { folder, upload } = await setup();
  const response = await upload([
    { key: 'one.md', body: '---\ntitle: First\n---\n# Other' },
    { key: 'two.md', body: '# Second' },
    { key: 'last-page.md', body: 'Notes' },
  ], true);

  const { pages } = response.json();
  expect(pages[0].title).toBe('First');
  expect(pages[1].title).toBe('Second');
  expect(pages[2].title).toBe('Last Page');
  expect(await readdir(folder)).toEqual([]);
});

test('a conflict holds back the batch until replacement is confirmed', async () => {
  const { folder, upload } = await setup();
  const original = join(folder, 'intro.md');
  await writeFile(original, 'Original');
  const intro = { key: 'start.md', body: '# Intro\n\nUpdated' };
  const notes = { key: 'notes.md', body: 'Notes' };

  const response = await upload([notes, intro]);
  expect(response.json().conflicts[0].canReplace).toBe(true);
  expect(await readdir(folder)).toEqual(['intro.md']);
  expect(await readFile(original, 'utf8')).toBe('Original');

  const saved = await upload([notes, { ...intro, decision: 'replace' }]);
  expect(saved.json().saved).toBe(true);
  expect(await readFile(original, 'utf8')).toBe('---\ntitle: Intro\n---\n\nUpdated');
  expect(await readdir(folder)).toContain('notes.md');
});

test('keeping both gives duplicate titles separate filenames', async () => {
  const { folder, upload } = await setup();
  await upload([
    { key: 'first.md', body: '# Intro\nFirst' },
    { key: 'second.md', body: '# Intro\nSecond', decision: 'keep' },
  ]);

  expect(await readFile(join(folder, 'intro.md'), 'utf8')).toContain('First');
  expect(await readFile(join(folder, 'intro-2.md'), 'utf8')).toContain('Second');
});

test('invalid UTF-8 stops the entire upload', async () => {
  const { folder, upload } = await setup();
  const response = await upload([
    { key: 'notes.md', body: 'Hello' },
    { key: 'broken.md', body: new Uint8Array([255]) },
  ]);

  expect(response.json().errors[0].file).toBe('broken.md');
  expect(await readdir(folder)).toEqual([]);
});

test('a failed folder update restores replaced pages', async () => {
  const { folder, upload } = await setup();
  await mkdir(join(folder, '_meta.json'));
  const original = join(folder, 'intro.md');
  await writeFile(original, 'Original');

  const response = await upload([
    { key: 'intro.md', body: 'Updated', decision: 'replace' },
    { key: 'new.md', body: 'New' },
  ]);

  expect(response.statusCode).toBe(409);
  expect(await readFile(original, 'utf8')).toBe('Original');
  expect(await readdir(folder)).not.toContain('new.md');
});
