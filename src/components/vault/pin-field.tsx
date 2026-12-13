'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/controls';

export function validPin(pin: string) {
  return /^\d{4,12}$/.test(pin);
}

export function PinField({
  label,
  value,
  onChange,
  hint,
  optional,
  disabled,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (pin: string) => void;
  hint?: string;
  optional?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;
  const toggleLabel = `${visible ? 'Hide' : 'Show'} ${label}`;

  useEffect(() => {
    if (!visible) return;
    const hide = () => setVisible(false);
    const form = input.current?.form;
    // Cover native file pickers, switching apps and validation failures.
    form?.addEventListener('submit', hide, true);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', hide);
    const timeout = window.setTimeout(hide, 30000);
    return () => {
      form?.removeEventListener('submit', hide, true);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', hide);
      window.clearTimeout(timeout);
    };
  }, [visible]);

  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="pin-input">
        <Input
          ref={input}
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          type={visible ? 'text' : 'password'}
          inputMode="numeric"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          disabled={disabled}
          maxLength={12}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
          required={!optional}
        />
        <button
          type="button"
          className="pin-visibility"
          disabled={disabled}
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-controls={id}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setVisible((shown) => !shown)}
        >
          <VisibilityIcon size={18} aria-hidden="true" />
        </button>
      </div>
      {hint && (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
    </div>
  );
}

export function FallbackToggle({
  open,
  onToggle,
  disabled,
  label,
}: {
  open: boolean;
  onToggle: () => void;
  disabled: boolean;
  label: string;
}) {
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <Button
      type="button"
      variant="ghost"
      aria-expanded={open}
      disabled={disabled}
      onClick={onToggle}
    >
      {label}
      <Chevron aria-hidden size={16} />
    </Button>
  );
}
