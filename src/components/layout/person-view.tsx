'use client';
import { createContext, useContext, useState } from 'react';
import { useVault } from '../vault/context';
import { people, personColor } from '@/lib/ledger/people';
/**
 * Whose money the workspace is showing: null for everyone, '' for the vault
 * owner, or another person's name. Kept in memory only, so no names leave the
 * encrypted vault.
 */
const PersonView = createContext<{ person: string | null; setPerson: (p: string | null) => void }>({
  person: null,
  setPerson: () => {},
});
export function PersonViewProvider({ children }: { children: React.ReactNode }) {
  const [person, setPerson] = useState<string | null>(null);
  return <PersonView.Provider value={{ person, setPerson }}>{children}</PersonView.Provider>;
}
export function usePersonView() {
  const view = useContext(PersonView),
    vault = useVault(),
    others = people(
      vault.accounts.filter((a) => !a.archived),
      vault.transactions,
    );
  // A person whose accounts were all removed falls back to everyone.
  const person =
    view.person && !others.some((p) => p.toLowerCase() === view.person!.toLowerCase())
      ? null
      : view.person;
  return { person, setPerson: view.setPerson, others };
}
/** "Everyone · Yours · Sara" switch, shown once the vault holds someone else's money. */
export function PersonSwitch() {
  const { person, setPerson, others } = usePersonView(),
    vault = useVault();
  if (!others.length) return null;
  const me = vault.preferences?.name.trim().split(/\s+/)[0];
  const options: [string | null, string][] = [
    [null, 'Everyone'],
    ['', me ? `${me} (you)` : 'You'],
    ...others.map((p): [string, string] => [p, p]),
  ];
  return (
    <div className="ov-tabs person-switch" role="group" aria-label="Whose money">
      {options.map(([value, label]) => (
        <button
          key={value ?? '*'}
          type="button"
          aria-pressed={person === value}
          className={person === value ? 'active' : undefined}
          onClick={() => setPerson(value)}
        >
          {value && personColor(value) && (
            <i
              className="person-dot"
              style={{ background: personColor(value) }}
              aria-hidden="true"
            />
          )}
          {label}
        </button>
      ))}
    </div>
  );
}
