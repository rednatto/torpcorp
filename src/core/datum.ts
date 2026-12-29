import type { Datum, Manad } from './schema.ts';

const DYGN = 86_400_000;

export const dagnummer = (datum: Datum): number => Date.parse(`${datum}T00:00:00Z`) / DYGN;
export const datumFranDagnummer = (dag: number): Datum => new Date(dag * DYGN).toISOString().slice(0, 10);

export const manadAv = (datum: Datum): Manad => datum.slice(0, 7);
export const arAv = (datum: Datum | Manad): number => Number(datum.slice(0, 4));

export function manadPlus(manad: Manad, antal: number): Manad {
  const index = arAv(manad) * 12 + Number(manad.slice(5)) - 1 + antal;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** Inclusive; empty when `from` is after `tom`. */
export function manaderMellan(from: Manad, tom: Manad): Manad[] {
  const manader: Manad[] = [];
  for (let m = from; m <= tom; m = manadPlus(m, 1)) manader.push(m);
  return manader;
}

export const manaderIAr = (ar: number): Manad[] => manaderMellan(`${ar}-01`, `${ar}-12`);

export const sistaDagen = (manad: Manad): Datum =>
  datumFranDagnummer(dagnummer(`${manadPlus(manad, 1)}-01`) - 1);

/** Today in the user's own time zone. */
export function lokaltDatum(nu: Date): Datum {
  const tva = (n: number) => String(n).padStart(2, '0');
  return `${nu.getFullYear()}-${tva(nu.getMonth() + 1)}-${tva(nu.getDate())}`;
}
