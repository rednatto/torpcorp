import { expect, test } from 'vitest';
import { tolkaBelopp } from './belopp.ts';
import { formateraKr, formateraOre } from './format.ts';

test.each([
  ['1 234,50 kr', 123450],
  ['1.234,50', 123450],
  ['1\u00a0234,50\u00a0kr', 123450],
  ['1\u202f234\u202f567,89', 123456789],
  ['1234,5', 123450],
  ['1234', 123400],
  ['1.234', 123400],
  ['12.50', 1250],
  ['1 234.50', 123450],
  ['600:-', 60000],
  ['600,-', 60000],
  ['SEK 600,00', 60000],
  ['kr 600', 60000],
  ['0,00', 0],
  ['0,05', 5],
  ['-50,00', -5000],
  ['\u221250', -5000],
  ['50,00-', -5000],
  ['  42 ', 4200],
])('%j is %d öre', (text, ore) => {
  expect(tolkaBelopp(text)).toBe(ore);
});

test.each(['', 'kr', 'abc', '1,234', '1,234.50', '12 34', '1.23.456', '2026-03-01', '1 234,505', '5 st', '--5'])(
  '%j is not an amount',
  (text) => {
    expect(tolkaBelopp(text)).toBeNull();
  },
);

test('formatted amounts can be read back', () => {
  for (const ore of [0, 1, 99, 100, 123450, -123456789]) {
    expect(tolkaBelopp(formateraKr(ore))).toBe(ore);
    expect(tolkaBelopp(formateraOre(ore, { alltidOre: true }))).toBe(ore);
  }
});
