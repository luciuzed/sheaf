import type { Conflict, Decision } from '../lib/client-api';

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
