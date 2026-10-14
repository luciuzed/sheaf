export async function createFolder(title: string, parent: string[]): Promise<string[]> {
  const response = await fetch('/api/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sheaf': '1' },
    body: JSON.stringify({ title, parent }),
  });

  if (response.status === 401) {
    window.location.replace('/login');
    throw new Error('Your session expired. Sign in again.');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'Could not create the folder.');
  return result.path;
}
