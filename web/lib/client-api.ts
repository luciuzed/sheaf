import type { SearchHit } from '../../server/src/search/index.js';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function request<T>(method: Method, endpoint: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const headers = new Headers();
  if (method !== 'GET') headers.set('X-Sheaf', '1');
  let body;
  if (data instanceof FormData) {
    body = data;
  } else if (data !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(data);
  }
  const response = await fetch(endpoint, { method, headers, body, signal });

  if (response.status === 401) {
    window.location.replace('/login');
    throw new Error('Your session expired. Sign in again.');
  }
  if (response.status === 204) return undefined as T;
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'Could not complete the request.');
  return result;
}

export function signOut() {
  return request<void>('POST', '/api/logout');
}

export type LibrarySettings = {
  directory: string;
  mounts: string[];
  mounted: boolean;
  folders: string[];
  warning?: string;
};

export function getLibrarySettings(signal: AbortSignal, browse?: string) {
  let url = '/api/settings/library';
  if (browse) url += '?browse=' + encodeURIComponent(browse);
  return request<LibrarySettings>('GET', url, undefined, signal);
}

export function changeLibrary(directory: string) {
  return request('PUT', '/api/settings/library', { directory });
}

export async function searchPages(query: string, signal: AbortSignal) {
  const url = '/api/search?q=' + encodeURIComponent(query);
  const response = await request<{ results: SearchHit[] }>('GET', url, undefined, signal);
  return response.results;
}

export function previewPage(directory: string[], markdown: string, images: string[], signal: AbortSignal) {
  return request<{ html: string }>('POST', '/api/preview', { directory, markdown, images }, signal);
}

export async function createFolder(title: string, parent: string[]) {
  const result = await request<{ path: string[] }>('POST', '/api/folders', { title, parent });
  return result.path;
}

export async function renameFolder(path: string[], title: string) {
  const endpoint = '/api/folders/' + path.map(encodeURIComponent).join('/');
  const result = await request<{ path: string[] }>('PATCH', endpoint, { title });
  return result.path;
}

export function trashItem(kind: 'folder' | 'page', path: string[]) {
  const endpoint = kind === 'folder' ? '/api/folders/' : '/api/pages/';
  return request<void>('DELETE', endpoint + path.map(encodeURIComponent).join('/'));
}

export type Conflict = { kind: 'page' | 'image'; key: string; canReplace: boolean; name: string; message: string };

export type Problem = { file: string; line?: number; message: string };

export type SaveResult = {
  saved: boolean;
  pages: { key: string; title: string; path: string[] }[];
  errors: Problem[];
  warnings: Problem[];
  conflicts: Conflict[];
};

type PageDraft = {
  directory: string[];
  title: string;
  markdown: string;
  decision?: Decision;
  previous?: string[];
  files: UploadFile[];
};

export type Decision = 'keep' | 'replace' | 'rename';
export type UploadFile = { file: File; title?: string; decision?: Decision };

function withFiles(submission: object, files: UploadFile[]) {
  const imageDecisions: Record<string, Decision> = {};
  for (const { file, decision } of files) {
    if (!isMarkdown(file) && decision) imageDecisions[file.name] = decision;
  }
  const data = new FormData();
  data.append('submission', JSON.stringify({ ...submission, imageDecisions }));
  for (const { file } of files) data.append('file', file);
  return data;
}

export function savePage({ directory, title, markdown, decision, previous, files }: PageDraft) {
  const page = { key: 'editor', title, markdown, decision };
  const submission = { directory, pages: [page] };
  const data = files.length ? withFiles(submission, files) : submission;
  if (previous) {
    const path = previous.map(encodeURIComponent).join('/');
    return request<SaveResult>('PUT', '/api/pages/' + path, data);
  }
  return request<SaveResult>('POST', '/api/pages', data);
}

export function uploadPages(directory: string[], files: UploadFile[], checkOnly: boolean) {
  const pages = files.filter(item => isMarkdown(item.file)).map(({ file, title, decision }) => ({ key: file.name, title, decision }));
  const data = withFiles({ directory, pages, checkOnly }, files);
  return request<SaveResult>('POST', '/api/pages', data);
}

export function isMarkdown(file: File) {
  return file.name.toLowerCase().endsWith('.md');
}
