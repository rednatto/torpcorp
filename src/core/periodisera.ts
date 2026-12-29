import { dagnummer, datumFranDagnummer, manadAv } from './datum.ts';
import { fordela } from './fordela.ts';
import type { Manad, Ore, Period } from './schema.ts';

/** Spreads an amount evenly per day over an inclusive period, then sums per month. */
export function periodisera(belopp: Ore, period: Period): Map<Manad, Ore> {
  const forsta = dagnummer(period.from);
  const antalDagar = dagnummer(period.tom) - forsta + 1;
  const perManad = new Map<Manad, Ore>();
  fordela(belopp, Array<number>(antalDagar).fill(1)).forEach((dagsbelopp, i) => {
    const manad = manadAv(datumFranDagnummer(forsta + i));
    perManad.set(manad, (perManad.get(manad) ?? 0) + dagsbelopp);
  });
  return perManad;
}
