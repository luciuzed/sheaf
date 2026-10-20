import { lstat, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const internalFolders = [
  '/app', '/config', '/dev', '/etc', '/proc', '/run', '/sys', '/var/run', '/var/lib/docker',
];

function isInternal(folder: string) {
  return internalFolders.some(root => folder === root || folder.startsWith(root + '/'));
}

// Linux escapes spaces and backslashes in mountinfo with three octal digits.
function decodePath(path: string) {
  return path.replace(/\\([0-7]{3})/g, (_, digits) => String.fromCharCode(parseInt(digits, 8)));
}

export function mountCandidates(info: string) {
  const rows = info.split('\n').map(line => line.split(' '));
  const root = rows.find(row => row[4] === '/');
  if (!root) return [];

  const folders = new Set<string>();
  for (const row of rows) {
    const parent = row[1];
    const path = row[4];
    if (parent !== root[0] || !path) continue;

    const folder = decodePath(path);
    if (!folder.startsWith('/') || folder === '/' || isInternal(folder)) continue;
    folders.add(folder);
  }
  return [...folders].sort();
}

export async function mountedDirectories(configDir?: string) {
  const info = await readFile('/proc/self/mountinfo', 'utf8');
  const config = resolve(configDir ?? '/config');
  const folders = [];
  for (const path of mountCandidates(info)) {
    if (path === config || path.startsWith(config + '/')) continue;
    const entry = await lstat(path).catch(() => undefined);
    if (entry?.isDirectory()) folders.push(path);
  }
  return folders;
}
