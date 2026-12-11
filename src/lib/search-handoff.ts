/**
 * Passes a search typed in the workspace toolbar to the All entries page,
 * whether that page is already open or opens next.
 */
const EVENT = 'vaultledger:search';
let pending = '';
export function handOffSearch(query: string) {
  pending = query;
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: query }));
}
export function takeSearch() {
  const query = pending;
  pending = '';
  return query;
}
export function onSearch(listener: (query: string) => void) {
  const handler = (e: Event) => {
    pending = '';
    listener((e as CustomEvent<string>).detail);
  };
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
