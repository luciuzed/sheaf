async function request<T>(method: 'POST' | 'PUT', endpoint: string, data: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Sheaf': '1' },
    body: JSON.stringify(data),
    signal,
  });

  if (response.status === 401) {
    window.location.replace('/login');
    throw new Error('Your session expired. Sign in again.');
  }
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

type SaveResult = {
  saved: boolean;
  pages: { path: string[] }[];
  errors: { file: string; message: string }[];
  conflicts: { name: string; message: string }[];
};

type PageDraft = {
  directory: string[];
  title: string;
  markdown: string;
  keepBoth: boolean;
  previous?: string[];
};

export function savePage({ directory, title, markdown, keepBoth, previous }: PageDraft) {
  const decision = keepBoth ? 'keep' : undefined;
  const page = { key: 'editor', title, markdown, decision };
  if (previous) {
    const path = previous.map(encodeURIComponent).join('/');
    return request<SaveResult>('PUT', '/api/pages/' + path, { pages: [page] });
  }
  return request<SaveResult>('POST', '/api/pages', { directory, pages: [page] });
}
