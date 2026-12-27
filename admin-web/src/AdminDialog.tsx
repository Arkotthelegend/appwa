import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

export type AdminDialogInput = {
  label: string;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  initialValue?: string;
};

export type AdminDialogState = {
  title: string;
  description: string;
  summary?: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'destructive';
  input?: AdminDialogInput;
  onConfirm: (value: string) => void;
};

export function AdminDialog({
  state,
  onClose,
}: {
  state: AdminDialogState | null;
  onClose: () => void;
}) {
  const { lang } = useI18n();
  const [value, setValue] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!state) return;
    setValue(state.input?.initialValue ?? '');
    const focusTimer = requestAnimationFrame(() => {
      if (state.input) inputRef.current?.focus();
      else cancelRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [state, onClose]);

  if (!state) return null;

  const cancelLabel = state.cancelLabel ?? (lang === 'en' ? 'Cancel' : 'မလုပ်တော့ပါ');
  const trimmed = value.trim();
  const submitDisabled = Boolean(state.input?.required && !trimmed);

  function submit() {
    if (!state || submitDisabled) return;
    const callback = state.onConfirm;
    const submittedValue = trimmed;
    onClose();
    callback(submittedValue);
  }

  return (
    <div
      className="admin-dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="admin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-dialog-title"
        aria-describedby="admin-dialog-desc"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="admin-dialog-head">
          <h3 id="admin-dialog-title">{state.title}</h3>
          <button
            type="button"
            className="notes-icon-btn"
            aria-label={cancelLabel}
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p id="admin-dialog-desc" className="admin-dialog-desc">
          {state.description}
        </p>

        {state.summary && <div className="admin-dialog-summary">{state.summary}</div>}

        {state.input && (
          <label className="admin-dialog-field">
            <span>{state.input.label}</span>
            <textarea
              ref={inputRef}
              value={value}
              maxLength={state.input.maxLength ?? 500}
              required={state.input.required}
              placeholder={state.input.placeholder}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
        )}

        <div className="admin-dialog-actions">
          <Button ref={cancelRef} type="button" variant="outline" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant={state.tone === 'destructive' ? 'destructive' : 'default'}
            disabled={submitDisabled}
          >
            {state.confirmLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}
