type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function request<T>(method: Method, endpoint: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const headers = new Headers({ 'X-Sheaf': '1' });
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

export function previewPage(directory: string[], markdown: string, signal: AbortSignal) {
  return request<{ html: string }>('POST', '/api/preview', { directory, markdown }, signal);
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

export type Conflict = { key: string; canReplace: boolean; name: string; message: string };

export type Problem = { file: string; line?: number; message: string };

export type SaveResult = {
  saved: boolean;
  pages: { key: string; title: string; path: string[] }[];
  errors: Problem[];
  warnings: Problem[];
  pendingImages?: string[];
  conflicts: Conflict[];
};

type PageDraft = {
  directory: string[];
  title: string;
  markdown: string;
  decision?: Decision;
  previous?: string[];
};

export function savePage({ directory, title, markdown, decision, previous }: PageDraft) {
  const page = { key: 'editor', title, markdown, decision };
  if (previous) {
    const path = previous.map(encodeURIComponent).join('/');
    return request<SaveResult>('PUT', '/api/pages/' + path, { pages: [page] });
  }
  return request<SaveResult>('POST', '/api/pages', { directory, pages: [page] });
}

export type Decision = 'keep' | 'replace';
export type UploadFile = { file: File; title?: string; decision?: Decision };

export function uploadPages(directory: string[], files: UploadFile[], checkOnly: boolean) {
  const pages = files.filter(item => isMarkdown(item.file)).map(({ file, title, decision }) => ({ key: file.name, title, decision }));
  const data = new FormData();
  data.append('submission', JSON.stringify({ directory, pages, checkOnly }));
  for (const { file } of files) data.append('file', file);
  return request<SaveResult>('POST', '/api/pages', data);
}

export function isMarkdown(file: File) {
  return file.name.toLowerCase().endsWith('.md');
}
