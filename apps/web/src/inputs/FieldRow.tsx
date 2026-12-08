import { useState } from 'react';
import { checkField, isRequired, type FieldSpec } from './fields';
import './inputs.css';

/** One choice in a select. */
export interface FieldOption {
  value: string;
  label: string;
}

/** Props for one form field. */
export interface FieldRowProps {
  field: FieldSpec;
  value: number | string | undefined;
  assumed: boolean;
  onCommit: (value: number | string | undefined) => void;
  options?: FieldOption[] | undefined;
  hint?: string | undefined;
}

/**
 * One labelled input with its unit, range message and "Assumed" badge.
 *
 * The badge is data: it shows while the field id is still in `assumed`, so it
 * survives a reload and clears when the user confirms or edits the value
 * (PRD section 2).
 * @returns the field row
 */
export function FieldRow({ field, value, assumed, onCommit, options, hint }: FieldRowProps) {
  const [draft, setDraft] = useState<string>(value === undefined ? '' : String(value));
  const [problem, setProblem] = useState<string>();

  const commit = (raw: string): void => {
    if (raw === '') {
      setProblem(undefined);
      onCommit(undefined);
      return;
    }
    const numeric = options === undefined ? Number(raw) : raw;
    const check = checkField(field.id, numeric);
    if (!check.ok) {
      setProblem(check.message);
      return;
    }
    setProblem(undefined);
    onCommit(numeric);
  };

  const inputId = `field-${field.id.replace(/\./g, '-')}`;
  const messageId = `${inputId}-message`;

  return (
    <div className="field" data-testid={`field-row-${field.id}`}>
      <label className="field__label" htmlFor={inputId}>
        {field.label}
        <span className="field__unit">{field.unit}</span>
        {assumed ? (
          <span className="field__badge" data-testid={`assumed-${field.id}`} title="The app filled this in">
            Assumed
          </span>
        ) : null}
        {/* A reader could not tell which fields they had to fill in, so the row says so in words. */}
        <span
          className="field__need"
          data-testid={`need-${field.id}`}
          title={
            isRequired(field)
              ? 'A result needs this value'
              : `Optional: left empty, it is ${String(field.defaultValue)}`
          }
        >
          {isRequired(field) ? 'required' : `optional, ${String(field.defaultValue)}`}
        </span>
      </label>

      {options === undefined ? (
        <input
          id={inputId}
          className="field__input"
          data-testid={`field-${field.id}`}
          inputMode={field.min === undefined && field.max === undefined ? 'text' : 'decimal'}
          value={draft}
          aria-invalid={problem !== undefined}
          aria-describedby={problem === undefined ? undefined : messageId}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              commit(draft);
            }
          }}
        />
      ) : (
        <select
          id={inputId}
          className="field__input"
          data-testid={`field-${field.id}`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            commit(event.target.value);
          }}
        >
          <option value="">Not set</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}

      {/* The field's own sentence, so the meaning does not depend on a tooltip or the guide. */}
      <p className="field__hint">{hint ?? field.hint}</p>
      {problem === undefined ? null : (
        <p className="field__problem" id={messageId} role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
