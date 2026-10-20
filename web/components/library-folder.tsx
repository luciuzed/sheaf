import { FolderOpen } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { changeLibrary, getLibrarySettings, type LibrarySettings } from '../lib/client-api';

export function LibraryFolder({ close }: { close: () => void }) {
  const [library, setLibrary] = useState<LibrarySettings>();
  const [directory, setDirectory] = useState('');
  const [browse, setBrowse] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changed = library && directory.trim() !== library.directory;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const settings = await getLibrarySettings(signal, browse);
        if (signal.aborted) return;
        setLibrary(settings);
        if (!browse) setDirectory(settings.directory);
      } catch (failure) {
        if (signal.aborted) return;
        setError(failure instanceof Error ? failure.message : 'Could not load the folder list.');
      }
    }

    load();
    return () => controller.abort();
  }, [browse]);

  function selectFolder(path: string) {
    setDirectory(path);
    setBrowse(path);
    setError('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || saving || !directory.trim()) return;

    setSaving(true);
    setError('');
    try {
      await changeLibrary(directory.trim());
      window.location.assign('/');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not change the Markdown folder.');
      setSaving(false);
    }
  }

  return (
    <form className="library-settings" onSubmit={save}>
      <label htmlFor="library-root"><FolderOpen size={17} aria-hidden />Markdown folder</label>
      <p id="folder-hint">
        Choose a mount or type a folder inside it. Sheaf scans the selected folder for everyone. It will not create, move or edit files when you switch.
      </p>
      <div className="library-path">
        <input id="library-root" aria-describedby="folder-hint folder-base" required maxLength={1024}
          spellCheck={false} autoComplete="off" disabled={!library || saving} value={directory}
          onChange={event => {
            setDirectory(event.target.value);
            setError('');
          }} />
        <label className="mount-picker">
          <FolderOpen size={17} aria-hidden />Browse
          <select aria-label="Mounted folders" disabled={!library || saving} value=""
            onChange={event => selectFolder(event.target.value)}>
            <option value="" disabled>Mounted folders</option>
            {library?.folders.map(folder => <option key={folder} value={folder}>{folder}</option>)}
          </select>
        </label>
      </div>
      <p id="folder-base">
        {library?.mounted
          ? 'To add a location, mount it in Docker Compose and recreate the container. Use the path inside the container.'
          : 'Relative paths start in ' + (library?.mounts[0] ?? 'the shared folder') + '.'}
      </p>
      {library?.warning && <p className="warning" role="status">{library.warning}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="button" disabled={saving} onClick={close}>
          {changed ? 'Cancel' : 'Done'}
        </button>
        {changed && (
          <button type="submit" className="button primary" disabled={saving || !directory.trim()}>
            {saving ? 'Switching...' : 'Change folder'}
          </button>
        )}
      </div>
    </form>
  );
}
