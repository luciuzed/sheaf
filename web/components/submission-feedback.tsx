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
    <label className="field" aria-live="polite">
      {conflict.key !== 'editor' && <span>{conflict.key} ({conflict.name})</span>}
      {conflict.message}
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
    <div className={warning ? 'muted' : 'error'} role={warning ? 'status' : 'alert'}>
      {items.map(({ file, line, message }, index) => (
        <p key={index}>
          {file !== 'editor' && <strong>{file} </strong>}
          {line && <span>Line {line}. </span>}
          {message}
        </p>
      ))}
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
          <button type="button" className="button small" aria-label={'Remove ' + item.file.name}
            disabled={disabled} onClick={() => remove(item)}>
            <X size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}
