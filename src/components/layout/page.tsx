'use client';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { Button } from '../ui/button';
import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { monthLabel, previousMonth, today } from '@/lib/utils';
import { TopbarActions } from './topbar-slot';
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  aside,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  /** Shown at the right of the title, e.g. the Whose money switch. */
  aside?: React.ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {aside}
      {actions && <TopbarActions>{actions}</TopbarActions>}
    </header>
  );
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Month and year picker: arrows step a month, the label opens a year and month grid. */
export function MonthPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (month: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [year, setYear] = useState(Number(value.slice(0, 4)));
  const current = today().slice(0, 7);
  return (
    <div className="month-picker">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Previous month"
        onClick={() => onChange(previousMonth(value, -1))}
      >
        <ChevronLeft size={17} />
      </Button>
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setYear(Number(value.slice(0, 4)));
        }}
      >
        <Popover.Trigger asChild>
          <button type="button" className="month-trigger" aria-label="Select month and year">
            <CalendarDays size={15} aria-hidden="true" />
            <span>{monthLabel(value)}</span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="month-popover"
            sideOffset={8}
            align="center"
            collisionPadding={12}
          >
            <div className="month-popover-head">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous year"
                onClick={() => setYear((y) => y - 1)}
              >
                <ChevronLeft size={16} />
              </Button>
              <strong aria-live="polite">{year}</strong>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Next year"
                onClick={() => setYear((y) => y + 1)}
              >
                <ChevronRight size={16} />
              </Button>
            </div>
            <div className="month-grid" role="group" aria-label={`Months of ${year}`}>
              {MONTHS.map((name, i) => {
                const month = `${year}-${String(i + 1).padStart(2, '0')}`;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={month === value}
                    className={[month === value ? 'on' : '', month === current ? 'now' : ''].join(
                      ' ',
                    )}
                    onClick={() => {
                      onChange(month);
                      setOpen(false);
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="month-today"
              onClick={() => {
                onChange(current);
                setOpen(false);
              }}
            >
              This month
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Next month"
        onClick={() => onChange(previousMonth(value, 1))}
      >
        <ChevronRight size={17} />
      </Button>
    </div>
  );
}
