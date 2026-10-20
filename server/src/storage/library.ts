import { lstat, mkdir, readFile, readdir, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { RequestError } from '../errors.js';
import { createSearch } from '../search/index.js';
import { replaceFile } from './folders.js';
import { isSlug } from './names.js';

export type LibraryOptions = { configDir?: string; mounts?: string[] };

async function checkFolder(folder: string) {
  const info = await lstat(folder).catch(() => undefined);
  if (!info?.isDirectory()) {
    throw new RequestError(400, 'Choose an existing folder without symbolic links.');
  }
}

function inside(root: string, target: string) {
  const path = relative(root, target);
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep);
}

async function resolveFolder(base: string, mounts: string[], value: string) {
  const parts = value.split(/[\\/]/);
  const hasControlChars = Array.from(value).some(char => char.charCodeAt(0) < 32);
  if (!value || hasControlChars || parts.includes('..') || parts.some(part => part.toLowerCase() === '.trash')) {
    throw new RequestError(400, 'Choose a folder without parent references or trash folders.');
  }

  const target = resolve(base, value);
  const root = mounts.find(mount => inside(mount, target));
  if (!root) throw new RequestError(400, 'Choose a shared folder or a folder inside it.');

  // A link in any parent folder could point outside the shared directory.
  let current = root;
  await checkFolder(current);
  for (const part of relative(root, target).split(sep)) {
    if (!part) continue;
    current = join(current, part);
    await checkFolder(current);
  }
  const canonical = await realpath(target);
  if (relative(target, canonical)) {
    throw new RequestError(400, 'Choose a folder without symbolic links.');
  }
  return { root, folder: canonical };
}

async function indexFolder(directory: string) {
  const search = createSearch(directory);
  await search.refresh();
  return { directory, search };
}

export async function createLibrary(directory: string, options: LibraryOptions) {
  // Creating an unmounted data folder would put notes in the disposable container.
  if (options.mounts && !options.mounts.includes(resolve(directory))) {
    throw new Error('Mount the default library at ' + directory + '.');
  }
  if (!options.mounts) await mkdir(directory, { recursive: true });
  if ((await lstat(directory)).isSymbolicLink()) {
    throw new Error('The data folder must not be a symbolic link.');
  }

  const base = await realpath(directory);
  const mounts = options.mounts ?? [base];
  const configDir = options.configDir ?? join(dirname(base), '.sheaf');
  const config = join(configDir, 'library.json');
  let warning: string | undefined;

  async function restore() {
    let info;
    try {
      info = await lstat(config);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return indexFolder(base);
      throw error;
    }

    try {
      if (!info.isFile() || info.size > 8192) throw new Error('Invalid library settings.');
      const saved = JSON.parse(await readFile(config, 'utf8'));
      const { folder } = await resolveFolder(base, mounts, saved.directory);
      return await indexFolder(folder);
    } catch {
      warning = 'The saved folder is unavailable. Sheaf is using the default library.';
      return indexFolder(base);
    }
  }

  let active = await restore();

  function settings() {
    return { directory: active.directory, mounts, mounted: options.mounts !== undefined, warning };
  }

  async function browse(value: string) {
    const { folder, root } = await resolveFolder(base, mounts, value);
    const entries = await readdir(folder, { withFileTypes: true });
    const folders = new Set(mounts);
    if (relative(root, folder)) folders.add(dirname(folder));
    for (const entry of entries) {
      if (entry.isDirectory() && isSlug(entry.name)) folders.add(join(folder, entry.name));
    }
    return [...folders];
  }

  async function change(value: string) {
    const { folder } = await resolveFolder(base, mounts, value);
    const next = await indexFolder(folder);

    // Keep the current folder and its index until the new selection is on disk.
    try {
      await mkdir(configDir, { recursive: true });
      await replaceFile(configDir, 'library.json', JSON.stringify({ directory: folder }));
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
