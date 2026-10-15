async function post<T>(endpoint: string, data: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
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
  return post<{ html: string }>('/api/preview', { directory, markdown }, signal);
}

export async function createFolder(title: string, parent: string[]) {
  const result = await post<{ path: string[] }>('/api/folders', { title, parent });
  return result.path;
}

type SaveResult = {
  saved: boolean;
  pages: { path: string[] }[];
  conflicts: { name: string; message: string }[];
};

export function savePage(directory: string[], title: string, markdown: string, keepBoth: boolean) {
  const decision = keepBoth ? 'keep' : undefined;
  const page = { key: 'editor', title, markdown, decision };
  return post<SaveResult>('/api/pages', { directory, pages: [page] });
}
