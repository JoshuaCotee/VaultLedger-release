import type { Account } from './model';
/** The person an account belongs to; '' is the vault owner. */
export function personOf(account: Pick<Account, 'person'>) {
  return account.person?.trim() || '';
}
/** Other people whose money is kept in this vault, sorted by name. */
export function people(accounts: Pick<Account, 'person' | 'archived'>[]) {
  const names = new Map<string, string>();
  for (const a of accounts) {
    const name = personOf(a);
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}
/** True when the account belongs to the chosen person ('' = owner, null = everyone). */
export function belongsTo(account: Pick<Account, 'person'>, person: string | null) {
  return person === null || personOf(account).toLowerCase() === person.toLowerCase();
}
