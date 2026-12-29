import { expect, test } from 'vitest';
import { gissaLeverantor, tolkaFilnamn } from './gissa.ts';

test.each([
  ['2026-03-01 Sopbolaget.pdf', '2026-03-01', 'Sopbolaget'],
  ['faktura_elnatet_20260402.pdf', '2026-04-02', 'Elnatet'],
  ['faktura-20260402.pdf', '2026-04-02', null],
  ['Elnätet-2026-04-02-faktura.pdf', '2026-04-02', 'Elnätet'],
  ['Elnätet AB faktura 88123.pdf', null, 'Elnätet AB'],
  ['IMG_20260714_101500.jpg', '2026-07-14', null],
  ['Skannad bild 3.pdf', null, null],
  ['image.png', null, null],
])('%s', (namn, datum, leverantor) => {
  expect(tolkaFilnamn(namn)).toEqual({ datum, leverantor });
});

test('recognises a known supplier in the text of a bill', () => {
  const kanda = ['El', 'Elnätet', 'Elnätet Syd', 'Macken'];
  expect(gissaLeverantor('Faktura från ELNÄTET SYD AB', kanda)).toBe('Elnätet Syd');
  expect(gissaLeverantor('faktura_elnatet_2026.pdf', kanda)).toBe('Elnätet');
  expect(gissaLeverantor('Moms och element', kanda)).toBeNull();
});
