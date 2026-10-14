'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { createFolder } from '../lib/client-api';
import { docUrl, type FolderOption } from '../lib/content';

type CreateProps = {
  parents: FolderOption[];
  initial: string[];
};

export function CreateFlow({ parents, initial }: CreateProps) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState(initial.join('/'));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const parent = location ? location.split('/') : [];
  const kind = ['section', 'subsection', 'topic'][parent.length];
  const cancelUrl = initial.length ? docUrl(initial) : '/';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !title.trim()) return;

    setPending(true);
    setError('');
    try {
      const path = await createFolder(title.trim(), parent);
      router.push(docUrl(path));
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not create the folder.');
      setPending(false);
    }
  }

  return (
    <section>
      <h1>New {kind}</h1>
      <form className="form-stack" onSubmit={submit}>
        <label className="field">
          Title
          <input autoFocus required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <label className="field">
          Parent folder
          <select value={location} onChange={event => setLocation(event.target.value)}>
            <option value="">Top level</option>
            {parents.map(folder => {
              const value = folder.path.join('/');
              return <option key={value} value={value}>{folder.label}</option>;
            })}
          </select>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <Link className="button" href={cancelUrl}>Cancel</Link>
          <button type="submit" className="button primary" disabled={pending || !title.trim()}>
            {pending ? 'Creating' : 'Create ' + kind}
          </button>
        </div>
      </form>
    </section>
  );
}
