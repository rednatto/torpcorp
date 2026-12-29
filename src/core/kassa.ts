import { arAv } from './datum.ts';
import type { Data, Datum, Ore, Post } from './schema.ts';
import { summera, type Summa } from './summa.ts';

export type Kassa = {
  ingaende: Ore;
  inbetalningar: Summa;
  intakter: Summa;
  kostnader: Summa;
  utgaende: Ore;
};

/** Own outlays and estimates do not move the pot's cash. */
const rorKassan = (post: Post): boolean =>
  post.typ !== 'kostnad' || (post.betaldAv === 'kassan' && !post.uppskattad);

const kassaflode = (post: Post): Ore => (post.typ === 'kostnad' ? -post.total : post.belopp);

/**
 * Null for years that end before the opening balance. The opening balance is the balance at the
 * start of its day, so posts from that day on count.
 */
export function kassaUnderAr({ installningar, poster }: Data, ar: number): Kassa | null {
  const { datum: start, belopp } = installningar.ingaendeSaldo;
  if (arAv(start) > ar) return null;
  const forstaDag: Datum = `${ar}-01-01`;
  const raknade = poster.filter((p) => p.datum >= start && arAv(p.datum) <= ar && rorKassan(p));
  const underAret = raknade.filter((p) => p.datum >= forstaDag);
  const summa = (typ: Post['typ']) =>
    summera(underAret.filter((p) => p.typ === typ).map((p) => [p.id, p.typ === 'kostnad' ? p.total : p.belopp]));

  const ingaende = raknade.filter((p) => p.datum < forstaDag).reduce((s, p) => s + kassaflode(p), belopp);
  const [inbetalningar, intakter, kostnader] = [summa('inbetalning'), summa('intakt'), summa('kostnad')];
  return {
    ingaende,
    inbetalningar,
    intakter,
    kostnader,
    utgaende: ingaende + inbetalningar.belopp + intakter.belopp - kostnader.belopp,
  };
}
