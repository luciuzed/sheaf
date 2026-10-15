'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { createFolder } from '../lib/client-api';
import { docUrl, type FolderOption } from '../lib/content';
import { Editor } from './editor';

type CreateProps = {
  folderMode: boolean;
  parents: FolderOption[];
  initial: string[];
};

export function CreateFlow({ folderMode, parents, initial }: CreateProps) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState(initial.join('/'));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [writing, setWriting] = useState(false);
  const [newFolder, setNewFolder] = useState<string>();
  const [created, setCreated] = useState<FolderOption[]>([]);

  const parent = location ? location.split('/') : [];
  const kind = ['section', 'subsection', 'topic'][parent.length];
  const cancelUrl = initial.length ? docUrl(initial) : '/';
  const options = [...parents];
  const knownPaths = new Set(parents.map(folder => folder.path.join('/')));
  for (const folder of created) {
    if (!knownPaths.has(folder.path.join('/'))) options.push(folder);
  }

  async function makeFolder(name: string) {
    if (pending || !name.trim()) return;

    setPending(true);
    setError('');
    try {
      const path = await createFolder(name.trim(), parent);
      if (folderMode) {
        router.push(docUrl(path));
      } else {
        const current = options.find(option => option.path.join('/') === location);
        const label = current ? current.label + ' / ' + name.trim() : name.trim();
        setCreated([...created, { path, label }]);
        setLocation(path.join('/'));
        setNewFolder(undefined);
        setPending(false);
      }
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not create the folder.');
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (folderMode) {
      void makeFolder(title);
    } else if (location && title.trim()) {
      setWriting(true);
    }
  }

  function changeLocation(value: string) {
    setLocation(value);
    setNewFolder(undefined);
    setError('');
  }

  function folderKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (newFolder) void makeFolder(newFolder);
  }

  if (writing) {
    return <Editor directory={parent} initialTitle={title.trim()} onBack={() => setWriting(false)} />;
  }

  let submitLabel = folderMode ? 'Create ' + kind : 'Continue';
  if (pending) submitLabel = 'Creating';
  const canContinue = title.trim() && (folderMode || location) && newFolder === undefined;

  return (
    <section>
      <h1>{folderMode ? 'New ' + kind : 'New page'}</h1>
      <form className="form-stack" onSubmit={submit}>
        <label className="field">
          Title
          <input autoFocus required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <label className="field">
          {folderMode ? 'Parent folder' : 'Location'}
          <select value={location} disabled={pending} onChange={event => changeLocation(event.target.value)}>
            <option value="">{folderMode ? 'Top level' : 'Choose a section or folder'}</option>
            {options.map(folder => {
              const value = folder.path.join('/');
              return <option key={value} value={value}>{folder.label}</option>;
            })}
          </select>
        </label>
        {!folderMode && kind && newFolder === undefined && (
          <button type="button" className="button fit" onClick={() => setNewFolder('')}>
            Create new {kind}
          </button>
        )}
        {newFolder !== undefined && (
          <div className="inline-fields">
            <label className="field">
              New {kind} title
              <input
                autoFocus
                maxLength={200}
                value={newFolder}
                onKeyDown={folderKeyDown}
                onChange={event => setNewFolder(event.target.value)}
              />
            </label>
            <button type="button" className="button" disabled={pending || !newFolder.trim()}
              onClick={() => makeFolder(newFolder)}>Create</button>
            <button type="button" className="button" disabled={pending}
              onClick={() => setNewFolder(undefined)}>Cancel</button>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <Link className="button" href={cancelUrl}>Cancel</Link>
          <button type="submit" className="button primary" disabled={pending || !canContinue}>
            {submitLabel}
          </button>
        </div>
      </form>
    </section>
  );
}
