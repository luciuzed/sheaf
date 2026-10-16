'use client';

import { Upload, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { uploadPages, type SaveResult, type UploadFile } from '../lib/client-api';
import { ConflictChoice } from './submission-feedback';
import { docUrl } from '../lib/content';

type UploadProps = {
  directory: string[];
  title: string;
  files: UploadFile[];
  setFiles: (files: UploadFile[]) => void;
  onBack: () => void;
};

export function UploadFlow({ directory, title, files, setFiles, onBack }: UploadProps) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<SaveResult>();
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  function changeFiles(next: UploadFile[]) {
    setFiles(next.map(({ file, title }) => ({ file, title })));
    setResult(undefined);
    setError('');
    setChecked(false);
  }

  function add(selection: FileList) {
    if (pending || !selection.length) return;
    const next = new Map(files.map(item => [item.file.name, item]));
    for (const file of Array.from(selection)) {
      if (!file.name.toLowerCase().endsWith('.md')) {
        setError('Choose Markdown (.md) files only.');
        return;
      }
      next.set(file.name, { file });
    }
    if (next.size > 20) {
      setError('Choose up to 20 Markdown files at a time.');
      return;
    }
    changeFiles([...next.values()]);
  }

  function update(name: string, changes: Partial<UploadFile>) {
    setFiles(files.map(item => item.file.name === name ? { ...item, ...changes } : item));
    setChecked(false);
  }

  async function submit(checkOnly: boolean) {
    if (pending || !files.length) return;
    setPending(true);
    setChecked(false);
    setError('');
    try {
      const drafts = [...files];
      if (files.length === 1 && title && files[0].title === undefined) {
        drafts[0] = { ...files[0], title };
      }
      const status = await uploadPages(directory, drafts, checkOnly);
      setResult(status);
      setChecked(checkOnly && !status.errors.length && !status.conflicts.length);
      if (status.saved) {
        const destination = status.pages.length === 1 ? status.pages[0].path : directory;
        router.push(docUrl(destination));
        router.refresh();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not upload the files.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <h1>Upload Markdown</h1>
      <div className="form-stack">
        <div className="inline-fields">
          <span>Destination <Link href={docUrl(directory)}>{directory.join(' / ')}</Link></span>
          <button className="button small" disabled={pending} onClick={() => { changeFiles(files); onBack(); }}>Change</button>
        </div>
        <div className="drop-zone" onDragOver={event => event.preventDefault()} onDrop={event => {
          event.preventDefault();
          add(event.dataTransfer.files);
        }}>
          <Upload size={22} aria-hidden />
          <strong>Drop Markdown files here</strong>
          <button className="button" disabled={pending} onClick={() => picker.current?.click()}>Choose files</button>
          <input ref={picker} type="file" multiple accept=".md" hidden onChange={event => {
            if (event.target.files) add(event.target.files);
            event.target.value = '';
          }} />
        </div>
        {files.length > 0 && (
          <ul className="file-list">
            {files.map(item => (
              <li key={item.file.name}>
                <span>{item.file.name}</span>
                <button className="button small" aria-label={'Remove ' + item.file.name} disabled={pending}
                  onClick={() => changeFiles(files.filter(file => file !== item))}>
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {result?.pages.map(page => {
          const item = files.find(entry => entry.file.name === page.key);
          return (
            <label className="field" key={page.key}>
              Title for {page.key}
              <input disabled={pending} maxLength={200} value={item?.title ?? page.title}
                onChange={event => update(page.key, { title: event.target.value, decision: undefined })} />
            </label>
          );
        })}
        {result?.errors.map(problem => (
          <p className="error" role="alert" key={problem.file + problem.message}>{problem.file}: {problem.message}</p>
        ))}
        {result?.conflicts.map(conflict => {
          const item = files.find(entry => entry.file.name === conflict.key);
          return (
            <ConflictChoice key={conflict.key} conflict={conflict} decision={item?.decision}
              disabled={pending} onChange={decision => update(conflict.key, { decision })} />
          );
        })}
        {error && <p className="error" role="alert">{error}</p>}
        {checked && <p className="muted" role="status">Ready to save {files.length} {files.length === 1 ? 'page' : 'pages'}.</p>}
        <div className="form-actions">
          <button className="button" disabled={pending || !files.length} onClick={() => submit(true)}>Check files</button>
          <button className="button primary" disabled={pending || !checked} onClick={() => submit(false)}>
            {pending ? 'Working...' : 'Save upload'}
          </button>
        </div>
      </div>
    </section>
  );
}
