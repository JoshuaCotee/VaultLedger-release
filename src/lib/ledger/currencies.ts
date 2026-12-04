import reference from './currencies.json';
export const currencyOptions = reference.currencies;
export const currencies = currencyOptions.map((currency) => currency.code);
const byCode = new Map(currencyOptions.map((currency) => [currency.code, currency]));
export function currencyInfo(code: string) {
  const currency = byCode.get(code);
  if (!currency) throw new Error('Unsupported currency.');
  return currency;
}
export function currencyLabel(code: string) {
  const currency = currencyInfo(code);
  return `${currency.code} · ${currency.symbol} — ${currency.name}`;
}
