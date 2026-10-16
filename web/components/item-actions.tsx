'use client';

import { Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import type { TreeItem } from '../../server/src/storage/index.js';
import { renameFolder, trashItem } from '../lib/client-api';
import { docUrl } from '../lib/content';

function pageCount(item: TreeItem): number {
  if (item.kind === 'page') return 1;
  let count = 0;
  for (const child of item.children) count += pageCount(child);
  return count;
}

export function ItemActions({ item }: { item: TreeItem }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<'Rename' | 'Delete'>('Delete');
  const [title, setTitle] = useState(item.title);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const deleting = action === 'Delete';
  const count = pageCount(item);

  function open(action: 'Rename' | 'Delete') {
    setTitle(item.title);
    setAction(action);
    setError('');
    dialog.current?.showModal();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    try {
      let path;
      if (deleting) {
        await trashItem(item.kind, item.path);
        path = item.path.slice(0, -1);
      } else {
        path = await renameFolder(item.path, title);
      }
      dialog.current?.close();
      router.push(path.length ? docUrl(path) : '/');
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update the library.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-actions">
      {item.kind === 'folder' ? (
        <button className="button small" onClick={() => open('Rename')}>
          <Pencil size={14} aria-hidden />
          Rename
        </button>
      ) : (
        <Link href={'/edit/' + item.path.map(encodeURIComponent).join('/')} className="button small">
          <Pencil size={14} aria-hidden />
          Edit
        </Link>
      )}
      <button className="button small" onClick={() => open('Delete')}>
        <Trash2 size={14} aria-hidden />
        Delete
      </button>
      <dialog className="dialog" ref={dialog} aria-labelledby="action-title"
        onCancel={event => { if (pending) event.preventDefault(); }}>
        <form className="form-stack" onSubmit={submit}>
          <h2 id="action-title">{action} {item.title}{deleting && '?'}</h2>
          {deleting ? (
            <p>{count} {count === 1 ? 'page' : 'pages'} will be moved to the trash.</p>
          ) : (
            <label className="field">
              Title
              <input value={title} onChange={event => setTitle(event.target.value)}
                maxLength={200} required disabled={pending} />
            </label>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="button" onClick={() => dialog.current?.close()} disabled={pending}>
              Cancel
            </button>
            <button className={deleting ? 'button danger' : 'button primary'} disabled={pending}>
              {pending ? 'Working...' : action}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
