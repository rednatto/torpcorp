import type { Ore } from './schema.ts';

const HELTAL = /^(?:\d{1,3}(?:[ .]\d{3})+|\d+)$/;

/**
 * Reads an amount in kronor as written in Swedish: `1 234,50 kr`, `1.234,50`, `600:-`. Returns null
 * for anything ambiguous, such as `1,234`.
 */
export function tolkaBelopp(text: string): Ore | null {
  let t = text
    .replace(/[\s\u00a0\u2007\u2009\u202f]+/g, ' ')
    .replace(/[\u2212\u2013]/g, '-')
    .trim()
    .replace(/^(?:kr|sek)\b\.? ?/i, '')
    .replace(/ ?(?:kr|sek|kronor)\.?$/i, '')
    .replace(/(?::-|,-)$/, '')
    .trim();
  let tecken = 1;
  if (/^[+-]/.test(t) || /\d ?-$/.test(t)) {
    if (t.startsWith('-') || t.endsWith('-')) tecken = -1;
    t = t.replace(/^[+-] ?/, '').replace(/ ?-$/, '');
  }
  const delar = /^(.*?)(?:,(\d{1,2})|(?<!\.\d{3})\.(\d{1,2}))?$/.exec(t);
  if (!delar || !HELTAL.test(delar[1]!)) return null;
  const kronor = Number(delar[1]!.replace(/[ .]/g, ''));
  const ore = Number((delar[2] ?? delar[3] ?? '').padEnd(2, '0'));
  const summa = kronor * 100 + ore;
  if (!Number.isSafeInteger(summa)) return null;
  return summa === 0 ? 0 : tecken * summa;
}
