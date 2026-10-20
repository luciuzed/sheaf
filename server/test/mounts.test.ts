import { mkdir, readdir, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { createApp } from '../src/app.js';
import { mountCandidates } from '../src/storage/mounts.js';
import { libraryDirectory } from './library.js';

test('mount discovery skips system folders and nested mounts', () => {
  const info = [
    '1 0 0:1 / / rw - overlay overlay rw',
    '2 1 0:2 / /data rw - ext4 /dev/root rw',
    '3 1 0:3 / /config rw - ext4 /dev/root rw',
    '4 1 0:4 / /proc rw - proc proc rw',
    '5 1 0:5 / /run/secrets ro - tmpfs tmpfs ro',
    '6 1 0:6 / /My\\040Notes ro - ext4 /dev/root ro',
    '7 2 0:7 / /data/nested rw - ext4 /dev/root rw',
  ].join('\n');

  expect(mountCandidates(info)).toEqual(['/My Notes', '/data']);
});

async function sharedFolders() {
  const root = await libraryDirectory();
  const base = join(root, 'data');
  const notes = join(root, 'My Notes');
  await mkdir(base);
  await mkdir(notes);

  const app = await createApp(base, {}, { mounts: [base, notes] });
  onTestFinished(() => app.close());

  function select(directory: string) {
    return app.inject({
      method: 'PUT',
      url: '/api/settings/library',
      headers: { 'X-Sheaf': '1' },
      payload: { directory },
    });
  }

  return { app, base, notes, select };
}

test('a missing default mount is never created as a local directory', async () => {
  const root = await libraryDirectory();
  const base = join(root, 'data');

  await expect(createApp(base, {}, { mounts: [] })).rejects.toThrow('Mount the default library');
  expect(await readdir(root)).toEqual([]);
});

test('browsing a second mount stops at its root', async () => {
  const { app, base, notes } = await sharedFolders();
  const work = join(notes, 'Work');
  await mkdir(work);

  const response = await app.inject('/api/settings/library?browse=' + encodeURIComponent(notes));
  const settings = response.json();

  expect(settings.mounts).toEqual([base, notes]);
  expect(settings.folders).toEqual([base, notes, work]);
  expect(settings.directory).toBe(base);
});

test('switching mounts indexes existing pages without adding files', async () => {
  const { app, base, notes, select } = await sharedFolders();
  await writeFile(join(notes, 'README.md'), 'Cinnamon');

  const response = await select(notes);
  const search = await app.inject('/api/search?q=cinnamon');

  expect(response.json().directory).toBe(notes);
  expect(search.json().results[0].path).toEqual(['README']);
  expect(await readdir(base)).toEqual([]);
  expect(await readdir(notes)).toEqual(['README.md']);
});

test('a similar folder name does not count as a shared root', async () => {
  const { notes, select } = await sharedFolders();
  const privateFolder = notes + ' private';
  await mkdir(privateFolder);

  const response = await select(privateFolder);
  expect(response.statusCode).toBe(400);
});

test('a missing selection leaves the other mounts available', async () => {
  const { app, base, notes, select } = await sharedFolders();
  const drafts = join(notes, 'Drafts');
  await mkdir(drafts);
  await select(drafts);
  await rmdir(drafts);

  const response = await app.inject('/api/settings/library');

  expect(response.json().warning).toContain('unavailable');
  expect(response.json().folders).toContain(base);
});

test('a removed mount falls back to the default library on restart', async () => {
  const { app, base, notes, select } = await sharedFolders();
  await select(notes);
  await app.close();

  const restarted = await createApp(base, {}, { mounts: [base] });
  onTestFinished(() => restarted.close());
  const response = await restarted.inject('/api/settings/library');

  expect(response.json().directory).toBe(base);
  expect(response.json().warning).toContain('unavailable');
});
