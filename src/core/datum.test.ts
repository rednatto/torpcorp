import { expect, test } from 'vitest';
import { hittaDatum, tolkaDatum } from './datum.ts';

test.each([
  ['2026-03-01', '2026-03-01'],
  ['20260301', '2026-03-01'],
  ['2026/3/1', '2026-03-01'],
  ['1/3 2026', null],
  ['1/3/2026', '2026-03-01'],
  ['01.03.2026', '2026-03-01'],
  ['1 mars 2026', '2026-03-01'],
  [' 9 MAJ\u00a02026 ', '2026-05-09'],
  ['1 okt. 2026', '2026-10-01'],
  ['30 februari 2026', null],
  ['20261340', null],
  ['600,00', null],
])('%j is %j', (text, datum) => {
  expect(tolkaDatum(text)).toBe(datum);
});

test('finds dates in running text', () => {
  expect(hittaDatum('Faktura 2026-03-01, betalas senast 31 mars 2026. OCR 12320260301').map((t) => t.datum)).toEqual(['2026-03-01', '2026-03-31']);
});
