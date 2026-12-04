import { minorDigits, decimalMoney } from './calculate';
type Fraction = { n: bigint; d: bigint };
function fraction(n: bigint, d = 1n): Fraction {
  if (!d) throw new Error('Cannot divide by zero.');
  if (d < 0) {
    n = -n;
    d = -d;
  }
  let a = n < 0 ? -n : n,
    b = d;
  while (b) {
    const next = a % b;
    a = b;
    b = next;
  }
  const common = a || 1n;
  n /= common;
  d /= common;
  if (n.toString().length > 160 || d.toString().length > 160)
    throw new Error('Calculation is too large.');
  return { n, d };
}
export function calculateAmount(expression: string, currency: string) {
  const input = expression
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-')
    .replace(/\s/g, '');
  if (!input || input.length > 200) throw new Error('Enter a calculation.');
  const tokens = input.match(/\d+(?:\.\d*)?|\.\d+|[+*/()%\-]/g) || [];
  if (tokens.join('') !== input || tokens.length > 100) throw new Error('Check the calculation.');
  let index = 0;
  function atom(): Fraction {
    const token = tokens[index++];
    let result: Fraction;
    if (token === '+' || token === '-') {
      result = atom();
      if (token === '-') result = fraction(-result.n, result.d);
    } else if (token === '(') {
      result = sum();
      if (tokens[index++] !== ')') throw new Error('Close the bracket.');
    } else if (token && /^\d|^\./.test(token)) {
      const [whole, decimal = ''] = token.split('.');
      if (decimal.length > 24 || whole.length > 27) throw new Error('Number is too large.');
      result = fraction(BigInt((whole || '0') + decimal), 10n ** BigInt(decimal.length));
    } else throw new Error('Check the calculation.');
    while (tokens[index] === '%') {
      index++;
      result = fraction(result.n, result.d * 100n);
    }
    return result;
  }
  function product(): Fraction {
    let result = atom();
    while (tokens[index] === '*' || tokens[index] === '/') {
      const op = tokens[index++],
        right = atom();
      result =
        op === '*'
          ? fraction(result.n * right.n, result.d * right.d)
          : fraction(result.n * right.d, result.d * right.n);
    }
    return result;
  }
  function sum(): Fraction {
    let result = product();
    while (tokens[index] === '+' || tokens[index] === '-') {
      const op = tokens[index++],
        right = product();
      result = fraction(
        result.n * right.d + (op === '+' ? right.n : -right.n) * result.d,
        result.d * right.d,
      );
    }
    return result;
  }
  const result = sum();
  if (index !== tokens.length) throw new Error('Check the calculation.');
  const scaled = result.n * 10n ** BigInt(minorDigits(currency));
  let minor = scaled / result.d;
  const remainder = scaled % result.d;
  const absolute = remainder < 0 ? -remainder : remainder;
  if (absolute * 2n >= result.d) minor += scaled < 0 ? -1n : 1n;
  if (minor.toString().replace('-', '').length > 27) throw new Error('Result is too large.');
  return { value: decimalMoney(minor, currency), rounded: remainder !== 0n };
}
