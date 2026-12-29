import type { Installningar, Manad, Ore } from './schema.ts';

export type Planrad = { manadsbelopp: Ore; from: Manad };

/** The latest row with `from` at or before the month applies; no row means 0. */
export function manadsbelopp(rader: readonly Planrad[], manad: Manad): Ore {
  let galler: Planrad | undefined;
  for (const rad of rader) {
    if (rad.from <= manad && (!galler || rad.from > galler.from)) galler = rad;
  }
  return galler?.manadsbelopp ?? 0;
}

export const summeraPlan = (rader: readonly Planrad[], manader: readonly Manad[]): Ore =>
  manader.reduce((summa, m) => summa + manadsbelopp(rader, m), 0);

/** The first month in the plan, where "left to pay" starts counting. */
export function planensStart({ plan, bruksavgifter }: Installningar): Manad | null {
  return [...plan, ...bruksavgifter].map((r) => r.from).toSorted()[0] ?? null;
}
