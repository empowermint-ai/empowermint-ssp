// PayFast's two signature formats. Server only in practice: both need the passphrase.
// Checkout and ITN keep the fields in the order given; the subscriptions API sorts them by name.
import { createHash, timingSafeEqual } from 'node:crypto';

export type Fields = [name: string, value: string][];

/** Same output as PHP's urlencode, which PayFast signs with: upper-case hex and "+" for spaces. */
export function pfEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+');
}

const md5 = (text: string) => createHash('md5').update(text).digest('hex');

const join = (fields: Fields) => fields.map(([name, value]) => `${name}=${pfEncode(value)}`).join('&');

/** For the payment form: blank fields left out, values trimmed, passphrase last. */
export function formSignature(fields: Fields, passphrase: string): string {
  const filled = fields.map(([n, v]): [string, string] => [n, v.trim()]).filter(([, v]) => v !== '');
  return md5(join([...filled, ['passphrase', passphrase.trim()]]));
}

/** For the subscriptions API: headers, body and passphrase together, in alphabetical order. */
export function apiSignature(fields: Record<string, string>, passphrase: string): string {
  const all = Object.entries({ ...fields, passphrase }).filter(([, v]) => v !== '');
  return md5(join(all.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))));
}

/** Everything PayFast posted before the signature, blanks included, in the order it arrived. */
export function itnParamString(fields: Fields): string {
  const end = fields.findIndex(([name]) => name === 'signature');
  return join(end === -1 ? fields : fields.slice(0, end));
}

export function validItnSignature(fields: Fields, passphrase: string): boolean {
  const given = fields.find(([name]) => name === 'signature')?.[1] ?? '';
  const expected = md5(`${itnParamString(fields)}&passphrase=${pfEncode(passphrase.trim())}`);
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
