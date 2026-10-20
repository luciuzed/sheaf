'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { savePage, type Decision, type SaveResult, type UploadFile } from '../lib/client-api';
import { docUrl } from '../lib/content';
import { ConflictChoice, Problems } from './submission-feedback';
import { EditorPreview } from './editor-preview';
import { EditorSource } from './editor-source';

type EditorProps = {
  directory: string[];
  initialTitle: string;
  initialBody?: string;
  previous?: string[];
  onBack?: () => void;
};

const discardMessage = 'Discard unsaved changes to this page?';

export function Editor({ directory, initialTitle, initialBody = '', previous, onBack }: EditorProps) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState(initialTitle);
  const [markdown, setMarkdown] = useState(initialBody);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [result, setResult] = useState<SaveResult>();
  const [decision, setDecision] = useState<Decision>();
  const dirty = files.length > 0 || title !== initialTitle || markdown !== initialBody;

  useEffect(() => {
    function saveShortcut(event: KeyboardEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      if (document.querySelector('dialog[open]')) return;
      form.current?.requestSubmit();
    }

    window.addEventListener('keydown', saveShortcut);
    return () => window.removeEventListener('keydown', saveShortcut);
  }, []);

  useEffect(() => {
    if (!dirty || saving) return;

    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }

    function followLink(event: MouseEvent) {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) return;
      if (link.target && link.target !== '_self') return;
      if (link.href.split('#')[0] === location.href.split('#')[0]) return;
      if (!window.confirm(discardMessage)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    const originalUrl = location.href;
    const originalState = history.state;
    function goBack(event: PopStateEvent) {
      if (location.href.split('#')[0] === originalUrl.split('#')[0]) return;
      if (window.confirm(discardMessage)) return;

      event.stopImmediatePropagation();
      history.pushState(originalState, '', originalUrl);
    }

    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('popstate', goBack, true);
    document.addEventListener('click', followLink, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('popstate', goBack, true);
      document.removeEventListener('click', followLink, true);
    };
  }, [dirty, saving]);

  function changeTitle(value: string) {
    setTitle(value);
    setError('');
    setResult(undefined);
    setDecision(undefined);
  }

  function back() {
    if (dirty && !window.confirm(discardMessage)) return;
    if (previous) {
      router.push(docUrl(previous));
    } else {
      onBack?.();
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!title.trim()) {
      setError('Enter a title before saving.');
      return;
    }

    setSaving(true);
    setResult(undefined);
    setError('');
    try {
      const result = await savePage({ directory, title: title.trim(), markdown, decision, previous, files });
      if (result.saved) {
        router.push(docUrl(result.pages[0].path));
        router.refresh();
        return;
      }

      setResult(result);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the page.');
    }
    setSaving(false);
  }

  return (
    <section className="editor-container">
      <form ref={form} onSubmit={save} className="form-stack">
        <div className="content-heading">
          <h1>{previous ? 'Edit page' : 'New page'}</h1>
          <div className="form-actions">
            <button type="button" className="button" disabled={saving} onClick={back}>
              {previous ? 'Cancel' : 'Back'}
            </button>
            <button className="button primary" disabled={saving}>
              {saving ? 'Saving' : 'Save page'}
            </button>
          </div>
        </div>
        <label className="field">
          Page title
          <input maxLength={200} value={title} disabled={saving} onChange={event => changeTitle(event.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {result && <Problems items={result.errors} />}
        {result && <Problems items={result.warnings} warning />}
        {result?.conflicts.map(conflict => {
          if (conflict.kind === 'page') {
            return <ConflictChoice key={conflict.key} conflict={conflict} decision={decision}
              disabled={saving} onChange={setDecision} />;
          }
          const image = files.find(item => item.file.name === conflict.key);
          return (
            <ConflictChoice key={conflict.key} conflict={conflict} decision={image?.decision}
              disabled={saving} onChange={choice => {
                setFiles(files.map(item => item === image ? { ...item, decision: choice } : item));
              }} />
          );
        })}
      </form>
      <div className="editor-tabs" role="group" aria-label="Editor view">
        <button className="button" type="button" aria-pressed={tab === 'write'} onClick={() => setTab('write')}>
          Write
        </button>
        <button className="button" type="button" aria-pressed={tab === 'preview'} onClick={() => setTab('preview')}>
          Preview
        </button>
      </div>
      <div className="editor-grid" data-tab={tab}>
        <EditorSource markdown={markdown} onChange={setMarkdown} disabled={saving} files={files}
          onFiles={next => {
            setResult(undefined);
            setFiles(next);
          }} />
        <EditorPreview markdown={markdown} directory={directory} files={files} />
      </div>
    </section>
  );
}
