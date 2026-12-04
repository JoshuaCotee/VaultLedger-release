import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/controls';
import { monthLabel, previousMonth } from '@/lib/utils';
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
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
