import { Bold, CheckSquare, Code, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Quote, Strikethrough, Table2 } from 'lucide-react';
import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { imageFilename } from '../../server/src/markdown/image-name';
import type { UploadFile } from '../lib/client-api';
import { SelectedFiles } from './submission-feedback';
import { codeDelimiter, formatLines, insertBlock, markdownLink, type Selection } from '../lib/formatting';

const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'gray'];
const languages = [
  'text', 'bash', 'powershell', 'javascript', 'typescript', 'python', 'go',
  'rust', 'sql', 'json', 'yaml', 'html', 'css', 'dockerfile',
];
const table = '| Name | Value |\n| --- | --- |\n| Item | Value |';

type ToolProps = { label: string; action: () => void; children: ReactNode };

function Tool({ label, action, children }: ToolProps) {
  return (
    <button type="button" className="tool-button" title={label} aria-label={label}
      onMouseDown={event => event.preventDefault()} onClick={action}>
      {children}
    </button>
  );
}

type SourceProps = {
  files: UploadFile[];
  onFiles: (files: UploadFile[]) => void;
  markdown: string;
  onChange: (value: string) => void;
  disabled: boolean;
};

export function EditorSource({ markdown, onChange, disabled, files, onFiles }: SourceProps) {
  const images = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const linkRange = useRef<Selection>({ start: 0, end: 0 });
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');

  function addImages(incoming: FileList) {
    const taken = new Set(files.map(item => item.file.name));
    const selected: UploadFile[] = [];
    const links = [];
    setImageError('');
    for (const file of Array.from(incoming)) {
      if (taken.size >= 60) {
        setImageError('Choose up to 60 images.');
        break;
      }
      if (!/\.(png|jpe?g|gif|webp|svg)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
        setImageError('Choose PNG, JPEG, GIF, WebP, or SVG images up to 10 MB each.');
        continue;
      }
      const name = imageFilename(file.name, taken);
      taken.add(name);
      selected.push({ file: new File([file], name, { type: file.type }) });
      const alt = name.slice(0, name.lastIndexOf('.')).replace(/[-_]/g, ' ');
      links.push('![' + alt + '](' + name + ')');
    }
    if (!selected.length) return;
    onFiles([...files, ...selected]);
    block(links.join('\n\n'));
  }

  function selection() {
    const input = field.current!;
    return { start: input.selectionStart, end: input.selectionEnd };
  }

  function replace(range: Selection, text: string, start = text.length, end = start) {
    const before = markdown.slice(0, range.start);
    const after = markdown.slice(range.end);
    onChange(before + text + after);
    field.current?.focus();
    requestAnimationFrame(() => {
      field.current?.setSelectionRange(range.start + start, range.start + end);
    });
  }

  function wrap(open: string, close = open, placeholder = 'text') {
    const range = selection();
    const text = markdown.slice(range.start, range.end) || placeholder;
    replace(range, open + text + close, open.length, open.length + text.length);
  }

  function styleLines(marker: string) {
    const prefix = marker === 'normal' ? '' : marker;
    const change = formatLines(markdown, selection(), prefix);
    replace(change, change.text, change.cursor, change.text.length);
  }

  function block(text: string) {
    const range = selection();
    replace(range, insertBlock(markdown, range, text));
  }

  function codeBlock(language: string) {
    const { start, end } = selection();
    const code = markdown.slice(start, end) || 'code';
    const fence = codeDelimiter(code, 3);
    block(fence + language + '\n' + code + '\n' + fence);
  }

  function inlineCode() {
    const { start, end } = selection();
    const code = markdown.slice(start, end) || 'code';
    const ticks = codeDelimiter(code, 1);
    const spaced = code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '';
    if (spaced || code.startsWith('`') || code.endsWith('`')) {
      wrap(ticks + ' ', ' ' + ticks, 'code');
    } else {
      wrap(ticks, ticks, 'code');
    }
  }

  function callout(kind: string) {
    const { start, end } = selection();
    const text = markdown.slice(start, end) || 'Text';
    block('> [!' + kind + ']\n> ' + text.replaceAll('\n', '\n> '));
  }

  function colorText(color: string) {
    if (picker.current) picker.current.open = false;
    wrap('{' + color + '}', '{/' + color + '}');
  }

  function openLink() {
    const range = selection();
    linkRange.current = range;
    setLabel(markdown.slice(range.start, range.end));
    setAddress('');
    dialog.current?.showModal();
  }

  function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!address.trim()) return;
    dialog.current?.close();
    replace(linkRange.current, markdownLink(label, address));
  }

  function formatShortcut(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!event.ctrlKey && !event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key !== 'b' && key !== 'i') return;
    event.preventDefault();
    wrap(key === 'b' ? '**' : '*');
  }

  return (
    <div className="editor-source" inert={disabled}>
      <div className="toolbar" role="group" aria-label="Markdown formatting">
        <select aria-label="Text style" value="" onChange={event => styleLines(event.target.value)}>
          <option value="" disabled>Text style</option>
          <option value="normal">Normal text</option>
          <option value="$ ">Heading 1</option>
          <option value="$$ ">Heading 2</option>
          <option value="$$$ ">Heading 3</option>
        </select>
        <Tool label="Bold" action={() => wrap('**')}><Bold size={17} /></Tool>
        <Tool label="Italic" action={() => wrap('*')}><Italic size={17} /></Tool>
        <Tool label="Strikethrough" action={() => wrap('~~')}><Strikethrough size={17} /></Tool>
        <details className="color-picker" ref={picker}>
          <summary className="tool-button" title="Text color" aria-label="Text color">Color</summary>
          <div className="color-options">
            {colors.map(color => (
              <button key={color} type="button" className={'text-' + color} title={color}
                aria-label={'Text color ' + color} onClick={() => colorText(color)}>
                <span className="color-swatch" aria-hidden />
              </button>
            ))}
          </div>
        </details>
        <Tool label="Inline code" action={inlineCode}><Code size={17} /></Tool>
        <select aria-label="Code block language" value="" onChange={event => codeBlock(event.target.value)}>
          <option value="" disabled>Code block</option>
          {languages.map(language => <option key={language}>{language}</option>)}
        </select>
        <Tool label="Bulleted list" action={() => styleLines('- ')}><List size={17} /></Tool>
        <Tool label="Numbered list" action={() => styleLines('numbered')}><ListOrdered size={17} /></Tool>
        <Tool label="Checklist" action={() => styleLines('- [ ] ')}><CheckSquare size={17} /></Tool>
        <Tool label="Quote" action={() => styleLines('> ')}><Quote size={17} /></Tool>
        <select aria-label="Callout" value="" onChange={event => callout(event.target.value)}>
          <option value="" disabled>Callout</option>
          <option value="NOTE">Note</option>
          <option value="TIP">Tip</option>
          <option value="WARNING">Warning</option>
        </select>
        <Tool label="Link" action={openLink}><Link2 size={17} /></Tool>
        <Tool label="Image" action={() => images.current?.click()}><ImagePlus size={17} /></Tool>
        <Tool label="Table" action={() => block(table)}><Table2 size={17} /></Tool>
        <Tool label="Divider" action={() => block('---')}><Minus size={17} /></Tool>
      </div>
      <textarea
        ref={field}
        className="editor-input"
        aria-label="Markdown"
        autoFocus
        spellCheck={false}
        value={markdown}
        readOnly={disabled}
        onChange={event => onChange(event.target.value)}
        onKeyDown={formatShortcut}
        onPaste={event => {
          if (!event.clipboardData.files.length) return;
          event.preventDefault();
          addImages(event.clipboardData.files);
        }}
        onDragOver={event => {
          if (event.dataTransfer.types.includes('Files')) event.preventDefault();
        }}
        onDrop={event => {
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          addImages(event.dataTransfer.files);
        }}
      />
      <input type="file" hidden multiple ref={images} accept=".png,.jpg,.jpeg,.gif,.webp,.svg"
        onChange={event => {
          if (event.target.files) addImages(event.target.files);
          event.target.value = '';
        }} />
      {imageError && <p role="alert" className="error">{imageError}</p>}
      <SelectedFiles files={files} disabled={disabled} remove={item => onFiles(files.filter(file => file !== item))} />
      <dialog className="dialog" aria-label="Insert link" ref={dialog}>
        <form className="form-stack" onSubmit={addLink}>
          <h2>Insert link</h2>
          <label className="field">
            Link text
            <input value={label} onChange={event => setLabel(event.target.value)} />
          </label>
          <label className="field">
            Address
            <input required placeholder="https://example.com" value={address}
              onChange={event => setAddress(event.target.value)} />
          </label>
          <div className="form-actions">
            <button className="button" type="button" onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="button primary" type="submit">Insert link</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
