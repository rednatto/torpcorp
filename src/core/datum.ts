import { Datum, type Manad } from './schema.ts';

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

const MANADSNAMN = 'jan|feb|mar|apr|maj|jun|jul|aug|sep|okt|nov|dec';
/** As written on Swedish bills, with the day before the month. */
const DATUM = new RegExp(
  `(?<![\\d.,-])(?:(\\d{4})([-/.])(\\d{1,2})\\2(\\d{1,2})|((?:19|20)\\d{2})(\\d{2})(\\d{2})|(\\d{1,2})([-/.])(\\d{1,2})\\9(\\d{4})|(\\d{1,2})\\s(${MANADSNAMN})[a-z]*\\.?\\s(\\d{4}))(?!\\d)`,
  'gi',
);

/** The dates in a text, with where they are written. */
export function hittaDatum(text: string): { datum: Datum; start: number; slut: number }[] {
  return [...text.matchAll(DATUM)].flatMap((t) => {
    const manadsnummer = t[13] && MANADSNAMN.split('|').indexOf(t[13].toLowerCase()) + 1;
    const [ar, manad, dag] = [t[1] ?? t[5] ?? t[11] ?? t[14], t[3] ?? t[6] ?? t[10] ?? manadsnummer, t[4] ?? t[7] ?? t[8] ?? t[12]];
    const datum = Datum.safeParse(`${ar}-${String(manad).padStart(2, '0')}-${dag!.padStart(2, '0')}`);
    return datum.success ? [{ datum: datum.data, start: t.index, slut: t.index + t[0].length }] : [];
  });
}

/** Null when the text is anything but one date. */
export function tolkaDatum(text: string): Datum | null {
  const trimmad = text.trim();
  const [traff] = hittaDatum(trimmad);
  return traff && traff.start === 0 && traff.slut === trimmad.length ? traff.datum : null;
}

/** Today in the user's own time zone. */
export function lokaltDatum(nu: Date): Datum {
  const tva = (n: number) => String(n).padStart(2, '0');
  return `${nu.getFullYear()}-${tva(nu.getMonth() + 1)}-${tva(nu.getDate())}`;
}
