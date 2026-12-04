'use client';
import { useId, useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Search, Check, ChevronDown } from 'lucide-react';
import { currencyOptions, currencyInfo } from '@/lib/ledger/currencies';
export function CurrencySelect({
  value,
  onValueChange,
  disabled = false,
  label = 'Currency',
}: {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(''),
    [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null),
    list = useId();
  const filtered = useMemo(
    () =>
      currencyOptions.filter((c) =>
        `${c.code} ${c.name} ${c.symbol}`.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [query],
  );
  const selected = value ? currencyInfo(value) : null;
  function choose(code: string) {
    onValueChange(code);
    setOpen(false);
  }
  function move(index: number) {
    const next = Math.max(0, Math.min(filtered.length - 1, index));
    setActive(next);
    document.getElementById(`${list}-${next}`)?.scrollIntoView({ block: 'nearest' });
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setQuery('');
          setActive(0);
        }
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={list}
          disabled={disabled}
          className="input custom-select-trigger currency-trigger"
        >
          <span>
            {selected ? (
              <>
                <strong>{selected.code}</strong>
                <span className="currency-symbol">{selected.symbol}</span>
                <span className="currency-name">{selected.name}</span>
              </>
            ) : (
              <span className="muted">Choose a currency</span>
            )}
          </span>
          <ChevronDown size={16} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="currency-popover"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            input.current?.focus();
          }}
        >
          <div className="currency-search">
            <Search size={16} />
            <input
              ref={input}
              value={query}
              placeholder="Search currency or code…"
              aria-label="Search currencies"
              aria-controls={list}
              aria-activedescendant={filtered.length ? `${list}-${active}` : undefined}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  move(active + (e.key === 'ArrowDown' ? 1 : -1));
                }
                if (e.key === 'Home') {
                  e.preventDefault();
                  move(0);
                }
                if (e.key === 'End') {
                  e.preventDefault();
                  move(filtered.length - 1);
                }
                if (e.key === 'Enter' && filtered[active]) {
                  e.preventDefault();
                  choose(filtered[active].code);
                }
              }}
            />
          </div>
          <div role="listbox" id={list} aria-label="Currencies" className="currency-results">
            {filtered.map((c, i) => (
              <button
                key={c.code}
                id={`${list}-${i}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={value === c.code}
                data-active={active === i || undefined}
                className="currency-option"
                onPointerMove={() => setActive(i)}
                onClick={() => choose(c.code)}
              >
                <span className="currency-symbol-tile">{c.symbol}</span>
                <span>
                  <strong>{c.code}</strong>
                  <span>{c.name}</span>
                </span>
                {c.code === value && <Check size={16} />}
              </button>
            ))}
            {!filtered.length && <p className="currency-empty">No matching currencies</p>}
          </div>
          <div className="currency-picker-footer">
            {filtered.length} currencies · codes keep symbols unambiguous
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
