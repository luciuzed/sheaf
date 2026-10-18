import { useEffect, useState } from 'react';
import { previewPage, type UploadFile } from '../lib/client-api';
import { MarkdownView } from './markdown-view';

type PreviewProps = {
  directory: string[];
  markdown: string;
  files: UploadFile[];
};

export function EditorPreview({ directory, markdown, files }: PreviewProps) {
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
    const urls: string[] = [];
    async function update() {
      try {
        const names = files.map(item => item.file.name);
        const result = await previewPage(directory, markdown, names, signal);
        if (signal.aborted) return;
        let preview = result.html;
        for (const { file } of files) {
          const url = URL.createObjectURL(file);
          urls.push(url);
          const source = '/preview-image/' + encodeURIComponent(file.name);
          preview = preview.replaceAll('src="' + source + '"', 'src="' + url + '"');
        }
        setHtml(preview);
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
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [directory, markdown, files]);

  return (
    <div className="editor-preview" aria-label="Live preview">
      <h2>Preview</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!error && html && <MarkdownView html={html} />}
      {!error && !html && <p className="muted">Your formatted page will appear here.</p>}
    </div>
  );
}
