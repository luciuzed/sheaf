import { useEffect, useState } from 'react';
import { previewPage } from '../lib/client-api';
import { MarkdownView } from './markdown-view';

type PreviewProps = {
  directory: string[];
  markdown: string;
};

export function EditorPreview({ directory, markdown }: PreviewProps) {
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!markdown.trim()) {
      setHtml('');
      setError('');
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    async function update() {
      try {
        const result = await previewPage(directory, markdown, signal);
        if (signal.aborted) return;
        setHtml(result.html);
        setError('');
      } catch (failure) {
        if (signal.aborted) return;
        setError(failure instanceof Error ? failure.message : 'Could not load the preview.');
      }
    }

    // Wait for a pause in typing and cancel requests for older drafts.
    const timer = window.setTimeout(update, 140);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [directory, markdown]);

  return (
    <div className="editor-preview" aria-label="Live preview">
      <h2>Preview</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!error && html && <MarkdownView html={html} />}
      {!error && !html && <p className="muted">Your formatted page will appear here.</p>}
    </div>
  );
}
