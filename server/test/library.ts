import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import { createApp } from '../src/app.js';

export async function libraryDirectory() {
  const root = await mkdtemp(join(tmpdir(), 'sheaf-'));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  return root;
}

export async function openLibrary() {
  const root = await libraryDirectory();
  const directory = join(root, 'notes');
  const app = await createApp(directory);
  onTestFinished(() => app.close());

  return { app, directory, root };
}
