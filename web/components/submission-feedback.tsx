import type { Conflict, Decision, Problem } from '../lib/client-api';

type ConflictProps = {
  conflict: Conflict;
  decision?: Decision;
  disabled: boolean;
  onChange: (choice?: Decision) => void;
};

export function ConflictChoice({ conflict, decision, disabled, onChange }: ConflictProps) {
  function choose(value: string) {
    if (value === 'keep' || value === 'replace') onChange(value);
    else onChange(undefined);
  }

  return (
    <label className="field" aria-live="polite">
      {conflict.key !== 'editor' && <span>{conflict.key} ({conflict.name})</span>}
      {conflict.message}
      <select disabled={disabled} value={decision ?? ''} onChange={event => choose(event.target.value)}>
        <option value="">Choose an action</option>
        {conflict.canReplace && <option value="replace">Replace</option>}
        <option value="keep">Keep both</option>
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
