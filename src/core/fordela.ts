import type { Ore } from './schema.ts';

/**
 * Splits an amount by integer weights with the largest remainder method; ties go to the
 * earliest in the list. BigInt because amount × weight can exceed 2^53 when the weights are
 * themselves amounts.
 */
export function fordela(belopp: Ore, vikter: readonly number[]): Ore[] {
  if (belopp === 0) return vikter.map(() => 0);
  if (belopp < 0) return fordela(-belopp, vikter).map((d) => 0 - d);

  let w = vikter.map(BigInt);
  let summa = w.reduce((a, b) => a + b, 0n);
  if (summa === 0n) throw new RangeError('Beloppet går inte att fördela: vikterna är noll');
  if (summa < 0n) {
    summa = -summa;
    w = w.map((v) => -v);
  }

  const delar = w.map((vikt, i) => {
    const produkt = BigInt(belopp) * vikt;
    const rest = ((produkt % summa) + summa) % summa;
    return { i, hel: (produkt - rest) / summa, rest };
  });
  const kvar = Number(BigInt(belopp) - delar.reduce((a, d) => a + d.hel, 0n));
  const turordning = delar.toSorted((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1));
  for (const d of turordning.slice(0, kvar)) d.hel += 1n;
  return delar.map((d) => Number(d.hel));
}
