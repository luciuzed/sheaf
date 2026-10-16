'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { savePage } from '../lib/client-api';
import { docUrl } from '../lib/content';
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
  const [conflict, setConflict] = useState('');
  const [keepBoth, setKeepBoth] = useState(false);
  const dirty = title !== initialTitle || markdown !== initialBody;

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
      if (!link || link.getAttribute('href')?.startsWith('#')) return;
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
    setConflict('');
    setKeepBoth(false);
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
    setError('');
    try {
      const result = await savePage({ directory, title: title.trim(), markdown, keepBoth, previous });
      if (result.saved) {
        router.push(docUrl(result.pages[0].path));
        router.refresh();
        return;
      }

      if (result.errors.length) {
        setError(result.errors[0].message);
      } else {
        setConflict(result.conflicts[0].message);
      }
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
        {conflict && (
          <label className="field" aria-live="polite">
            {conflict} Change the title or keep both.
            <select disabled={saving} value={keepBoth ? 'keep' : ''}
              onChange={event => setKeepBoth(event.target.value === 'keep')}>
              <option value="">Choose an action</option>
              <option value="keep">Keep both</option>
            </select>
          </label>
        )}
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
        <EditorSource markdown={markdown} onChange={setMarkdown} disabled={saving} />
        <EditorPreview markdown={markdown} directory={directory} />
      </div>
    </section>
  );
}
