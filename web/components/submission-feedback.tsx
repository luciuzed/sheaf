import { X } from 'lucide-react';
import type { Conflict, Decision, Problem, UploadFile } from '../lib/client-api';

type ConflictProps = {
  conflict: Conflict;
  decision?: Decision;
  disabled: boolean;
  onChange: (choice?: Decision) => void;
};

export function ConflictChoice({ conflict, decision, disabled, onChange }: ConflictProps) {
  function choose(value: string) {
    if (value === 'keep' || value === 'replace' || value === 'rename') onChange(value);
    else onChange(undefined);
  }

  return (
    <label className="field conflict" aria-live="polite">
      <span><strong>{conflict.name}</strong> already exists. {conflict.message}</span>
      <select disabled={disabled} value={decision ?? ''} onChange={event => choose(event.target.value)}>
        <option value="">Choose an action</option>
        {conflict.canReplace && <option value="replace">Replace</option>}
        {conflict.kind === 'image' ? (
          <option value="rename">Rename uploaded image</option>
        ) : (
          <option value="keep">Keep both</option>
        )}
      </select>
    </label>
  );
}

export function Problems({ items, warning = false }: { items: Problem[]; warning?: boolean }) {
  if (!items.length) return null;
  return (
    <div role={warning ? 'status' : 'alert'}>
      <ul className={warning ? 'status-list warning' : 'status-list error'}>
        {items.map(({ file, line, message }, index) => (
          <li key={index}>
            <strong>{file}{line !== undefined && ', line ' + line}</strong> {message}
          </li>
        ))}
      </ul>
    </div>
  );
}

type FileListProps = {
  files: UploadFile[];
  disabled: boolean;
  remove: (item: UploadFile) => void;
};

export function SelectedFiles({ files, disabled, remove }: FileListProps) {
  if (!files.length) return null;
  return (
    <ul className="file-list">
      {files.map(item => (
        <li key={item.file.name}>
          <span>{item.file.name}</span>
          <button type="button" className="icon-button" aria-label={'Remove ' + item.file.name}
            disabled={disabled} onClick={() => remove(item)}>
            <X size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}
