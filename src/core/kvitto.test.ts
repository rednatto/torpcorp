import { expect, test } from 'vitest';
import { skrivKvittotext, tolkaKvittotext, type Kvitto } from './kvitto.ts';

const kvitto: Kvitto = {
  format: 'torpkassa-kvitto',
  version: 1,
  betaldAv: 'Åsa',
  belopp: 61250,
  datum: '2026-07-14',
  kategori: 'Drivmedel',
  leverantor: 'Macken',
  notering: 'Bensin till röjsågen\n--- två rader',
  filer: [{ namn: 'kvitto.jpg', sha256: 'a'.repeat(64) }],
};

test('the text is readable and carries the data', () => {
  const text = skrivKvittotext(kvitto);
  expect(text).toContain('Belopp: 612,50\u00a0kr');
  expect(tolkaKvittotext(text)).toEqual(kvitto);
  expect(tolkaKvittotext(text.replaceAll('\n', '\r\n'))).toEqual(kvitto);
});

test('a receipt without a supplier is still read', () => {
  const { leverantor, ...utan } = kvitto;
  expect(leverantor).toBe('Macken');
  const text = skrivKvittotext(kvitto).replace(/  "leverantor": "Macken",\n/, '');
  expect(tolkaKvittotext(text)).toEqual({ ...utan, leverantor: '' });
});

test('other or damaged text is not a receipt', () => {
  expect(tolkaKvittotext('Hej')).toBeNull();
  expect(tolkaKvittotext(skrivKvittotext(kvitto).slice(0, -10))).toBeNull();
  expect(tolkaKvittotext(skrivKvittotext({ ...kvitto, belopp: 0.5 }))).toBeNull();
});
