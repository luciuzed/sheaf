import { lstat, mkdir, readFile, readdir, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { RequestError } from '../errors.js';
import { createSearch } from '../search/index.js';
import { replaceFile } from './folders.js';
import { isSlug } from './names.js';

export type LibraryOptions = { configDir?: string };

async function checkFolder(folder: string) {
  const info = await lstat(folder).catch(() => undefined);
  if (!info?.isDirectory()) {
    throw new RequestError(400, 'Choose an existing folder without symbolic links.');
  }
}

async function resolveFolder(base: string, value: string) {
  const parts = value.split(/[\\/]/);
  if (!value || parts.includes('..') || parts.some(part => part.toLowerCase() === '.trash')) {
    throw new RequestError(400, 'Choose a folder without parent references or trash folders.');
  }

  const target = resolve(base, value);
  const path = relative(base, target);
  if (isAbsolute(path) || path === '..' || path.startsWith('..' + sep)) {
    throw new RequestError(400, 'Choose the shared folder or a folder inside it.');
  }

  // A link in any parent folder could point outside the shared directory.
  let current = base;
  await checkFolder(current);
  for (const part of path.split(sep)) {
    if (!part) continue;
    current = join(current, part);
    await checkFolder(current);
  }
  const canonical = await realpath(target);
  if (relative(target, canonical)) {
    throw new RequestError(400, 'Choose a folder without symbolic links.');
  }
  return canonical;
}

async function indexFolder(directory: string) {
  const search = createSearch(directory);
  await search.refresh();
  return { directory, search };
}

export async function createLibrary(directory: string, options: LibraryOptions) {
  await mkdir(directory, { recursive: true });
  if ((await lstat(directory)).isSymbolicLink()) {
    throw new Error('The data folder must not be a symbolic link.');
  }

  const base = await realpath(directory);
  const configDir = options.configDir ?? join(dirname(base), '.sheaf');
  const config = join(configDir, 'library.json');
  let warning: string | undefined;

  async function restore() {
    try {
      const info = await lstat(config);
      if (!info.isFile() || info.size > 8192) throw new Error('Invalid library settings.');
      const saved = JSON.parse(await readFile(config, 'utf8'));
      const target = await resolveFolder(base, saved.directory);
      return await indexFolder(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        warning = 'The saved folder is unavailable. Sheaf is using the default library.';
      }
      return indexFolder(base);
    }
  }

  let active = await restore();

  function settings() {
    return { directory: active.directory, mounts: [base], warning };
  }

  async function browse(value: string) {
    const folder = await resolveFolder(base, value);
    const entries = await readdir(folder, { withFileTypes: true });
    const folders = new Set([base]);
    if (relative(base, folder)) folders.add(dirname(folder));
    for (const entry of entries) {
      if (entry.isDirectory() && isSlug(entry.name)) folders.add(join(folder, entry.name));
    }
    return [...folders];
  }

  async function change(value: string) {
    const target = await resolveFolder(base, value);
    const next = await indexFolder(target);

    // Keep the current folder and its index until the new selection is on disk.
    try {
      await mkdir(configDir, { recursive: true });
      await replaceFile(configDir, 'library.json', JSON.stringify({ directory: target }));
    } catch {
      throw new RequestError(400, 'Could not save the selection. Check the settings folder permissions.');
    }

    active = next;
    warning = undefined;
    return settings();
  }

  return {
    get directory() { return active.directory; },
    get search() { return active.search; },
    settings,
    browse,
    change,
  };
}
