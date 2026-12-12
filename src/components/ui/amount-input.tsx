'use client';
import { useState, type Ref } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Calculator, Delete } from 'lucide-react';
import { calculateAmount } from '@/lib/ledger/calculator';
import { Input } from './controls';
import { Button } from './button';
export function AmountInput({
  value,
  onChange,
  currency,
  disabled,
  allowNegative = false,
  name,
  onBlur,
  ref,
  'aria-label': label,
}: {
  value: string;
  onChange: (value: string) => void;
  currency: string;
  disabled?: boolean;
  allowNegative?: boolean;
  name?: string;
  onBlur?: () => void;
  ref?: Ref<HTMLInputElement>;
  'aria-label'?: string;
}) {
  const [open, setOpen] = useState(false),
    [expression, setExpression] = useState('');
  let result: ReturnType<typeof calculateAmount> | null = null,
    error = '';
  try {
    result = calculateAmount(expression, currency);
    if (!allowNegative && result.value.startsWith('-')) {
      error = 'Use a positive amount.';
      result = null;
    }
  } catch (e) {
    error = e instanceof Error ? e.message : 'Check the calculation.';
  }
  function apply() {
    if (result) {
      onChange(result.value);
      setOpen(false);
    }
  }
  return (
    <div className="amount-field">
      <Input
        ref={ref}
        name={name}
        aria-label={label}
        inputMode="decimal"
        value={value}
        disabled={disabled}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0.00"
      />
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setExpression(value || '0');
        }}
      >
        <Popover.Trigger asChild>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Open calculator"
            disabled={disabled}
          >
            <Calculator size={17} />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="calculator-popover" sideOffset={7} collisionPadding={12}>
            <div className="calculator-display">
              <span>{currency}</span>
              <Input
                aria-label="Calculation"
                value={expression}
                onChange={(e) => setExpression(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    apply();
                  }
                }}
              />
              <strong>{result ? `${result.rounded ? '≈ ' : ''}${result.value}` : error}</strong>
            </div>
            <div className="calculator-keys">
              {[
                'C',
                '(',
                ')',
                '⌫',
                '7',
                '8',
                '9',
                '÷',
                '4',
                '5',
                '6',
                '×',
                '1',
                '2',
                '3',
                '−',
                '0',
                '.',
                '%',
                '+',
              ].map((key) => (
                <button
                  type="button"
                  key={key}
                  className={['÷', '×', '−', '+'].includes(key) ? 'calculator-operation' : ''}
                  aria-label={key === '⌫' ? 'Backspace' : key}
                  onClick={() =>
                    setExpression((current) =>
                      key === 'C'
                        ? ''
                        : key === '⌫'
                          ? current.slice(0, -1)
                          : current === '0' && /[1-9]/.test(key)
                            ? key
                            : current + key,
                    )
                  }
                >
                  {key === '⌫' ? <Delete size={17} /> : key}
                </button>
              ))}
            </div>
            <div className="calculator-footer">
              <Button type="button" disabled={!result} onClick={apply}>
                Use result
              </Button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
