// Updates bundled public reference data. No runtime network dependency.
import { writeFile } from 'node:fs/promises';
const isoUrl =
  'https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml';
const cldrUrl =
  'https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/en/currencies.json';
const [isoResponse, cldrResponse] = await Promise.all([fetch(isoUrl), fetch(cldrUrl)]);
if (!isoResponse.ok || !cldrResponse.ok)
  throw new Error('Unable to download official currency reference data.');
const xml = await isoResponse.text(),
  cldr = (await cldrResponse.json()).main.en.numbers.currencies;
const rows = new Map();
for (const match of xml.matchAll(/<CcyNtry>([\s\S]*?)<\/CcyNtry>/g)) {
  const field = (name) =>
    match[1].match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`))?.[1]?.trim();
  const code = field('Ccy'),
    minor = field('CcyMnrUnts');
  if (!code || !/^\d$/.test(minor || '')) continue;
  const label = cldr[code] || {};
  const symbols = {
    PKR: 'Rs',
    AED: 'د.إ',
    SAR: 'ر.س',
    KWD: 'د.ك',
    BHD: 'د.ب',
    OMR: 'ر.ع.',
    JOD: 'د.ا',
    QAR: 'ر.ق',
  };
  rows.set(code, {
    code,
    name: label.displayName || field('CcyNm')?.replaceAll('&amp;', '&'),
    symbol: symbols[code] || label['symbol-alt-narrow'] || label.symbol || code,
    digits: Number(minor),
  });
}
if (
  rows.size < 150 ||
  rows.get('PKR')?.digits !== 2 ||
  rows.get('JPY')?.digits !== 0 ||
  rows.get('KWD')?.digits !== 3
)
  throw new Error('Unexpected ISO currency data.');
const data = {
  source: isoUrl,
  symbolSource: cldrUrl,
  publication: xml.match(/Pblshd="([^"]+)"/)?.[1] || null,
  currencies: [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')),
};
await writeFile('src/lib/ledger/currencies.json', JSON.stringify(data, null, 2) + '\n');
console.log(
  `Bundled ${rows.size} ISO currencies and fund units with defined minor-unit precision; publication ${data.publication}.`,
);
