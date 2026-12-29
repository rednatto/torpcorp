import { describe, expect, test } from 'vitest';
import { fordela } from './fordela.ts';

const summa = (tal: number[]) => tal.reduce((a, b) => a + b, 0);

/** Small deterministic generator (mulberry32), so failures can be reproduced. */
function slump(fro: number) {
  return () => {
    fro = (fro + 0x6d2b79f5) | 0;
    let t = Math.imul(fro ^ (fro >>> 15), 1 | fro);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('fordela', () => {
  test('gives leftover öre by largest remainder, ties by list order', () => {
    expect(fordela(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(fordela(200, [1, 1, 1])).toEqual([67, 67, 66]);
    expect(fordela(10, [1, 2, 4])).toEqual([1, 3, 6]);
  });

  test('spreads the moms of the garbage bill', () => {
    expect(fordela(30_000, [60_000, 40_000])).toEqual([18_000, 12_000]);
  });

  test('never creates or loses an öre, and is never more than an öre off', () => {
    const r = slump(1);
    for (let i = 0; i < 2000; i++) {
      const vikter = Array.from({ length: 1 + Math.floor(r() * 12) }, () => Math.floor(r() * 1e9));
      vikter[0]! += 1;
      const belopp = Math.floor((r() - 0.5) * 1e10);
      const delar = fordela(belopp, vikter);
      expect(summa(delar)).toBe(belopp);
      const total = summa(vikter);
      delar.forEach((d, j) => expect(Math.abs(d - (belopp * vikter[j]!) / total)).toBeLessThan(1.001));
    }
  });

  test('a credit mirrors the charge exactly', () => {
    expect(fordela(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
  });

  test('accepts a discount row as a negative weight', () => {
    expect(fordela(225, [600, 400, -100])).toEqual([150, 100, -25]);
  });

  test('zero can always be split, anything else needs a weight', () => {
    expect(fordela(0, [0, 0])).toEqual([0, 0]);
    expect(() => fordela(1, [0, 0])).toThrow();
    expect(() => fordela(1, [])).toThrow();
  });
});
