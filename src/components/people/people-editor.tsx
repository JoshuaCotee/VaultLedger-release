'use client';
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { PERSON_COLORS, nextPersonColor, type PersonRecord } from '@/lib/ledger/people';
import { Button } from '../ui/button';
import { Input } from '../ui/controls';
/** A row of colour swatches to pick one person's colour. */
export function Swatches({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (color: string) => void;
  label: string;
}) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {PERSON_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={color}
          className={value === color ? 'on' : undefined}
          style={{ background: color }}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  );
}
/**
 * Add, recolour and remove the people whose money is kept in the vault.
 * Removing a person keeps their entries; they just lose their colour.
 */
export function PeopleEditor({
  people,
  onChange,
  disabled = false,
}: {
  people: PersonRecord[];
  onChange: (people: PersonRecord[]) => void;
  disabled?: boolean;
}) {
  const [name, setName] = useState(''),
    [color, setColor] = useState(nextPersonColor(people)),
    [error, setError] = useState('');
  function add() {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (people.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      setError(`${trimmed} is already on the list.`);
      return;
    }
    const next = [...people, { name: trimmed, color }];
    onChange(next);
    setName('');
    setError('');
    setColor(nextPersonColor(next));
  }
  return (
    <div className="people-editor">
      {people.length > 0 && (
        <ul className="people-list" aria-label="People">
          {people.map((p) => (
            <li key={p.name}>
              <span className="person-dot" style={{ background: p.color }} aria-hidden="true" />
              <strong>{p.name}</strong>
              <Swatches
                label={`Colour for ${p.name}`}
                value={p.color}
                onChange={(c) =>
                  onChange(people.map((x) => (x.name === p.name ? { ...x, color: c } : x)))
                }
              />
              <button
                type="button"
                className="ov-quick visible"
                aria-label={`Remove ${p.name}`}
                title="Remove"
                disabled={disabled}
                onClick={() => onChange(people.filter((x) => x.name !== p.name))}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="people-add">
        <Input
          aria-label="Person's name"
          placeholder="Name, e.g. Sara"
          value={name}
          maxLength={60}
          disabled={disabled}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <Swatches label="Colour for the new person" value={color} onChange={setColor} />
        <Button type="button" variant="secondary" disabled={disabled || !name.trim()} onClick={add}>
          <Plus size={16} /> Add person
        </Button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
