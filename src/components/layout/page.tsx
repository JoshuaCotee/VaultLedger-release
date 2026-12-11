import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/controls';
import { monthLabel, previousMonth } from '@/lib/utils';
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
export function MonthPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (month: string) => void;
}) {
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
      <label>
        <CalendarDays size={16} />
        <span>{monthLabel(value)}</span>
        <Input
          aria-label="Select month and year"
          type="month"
          value={value}
          min="1900-01"
          max="9999-12"
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
        />
      </label>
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
