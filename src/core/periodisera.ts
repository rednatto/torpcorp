import { dagnummer, manadAv, manaderMellan, sistaDagen } from './datum.ts';
import { fordela } from './fordela.ts';
import type { Manad, Ore, Period } from './schema.ts';

/** Divisible by 28, 29, 30 and 31, so that every share of a month is a whole number. */
const HEL_MANAD = 377_580;

/** Spreads an amount evenly over the months of an inclusive period. Partly covered months count by days. */
export function periodisera(belopp: Ore, period: Period): Map<Manad, Ore> {
  const manader = manaderMellan(manadAv(period.from), manadAv(period.tom));
  const vikter = manader.map((manad) => {
    const [forsta, sista] = [`${manad}-01`, sistaDagen(manad)];
    const from = period.from > forsta ? period.from : forsta;
    const tom = period.tom < sista ? period.tom : sista;
    const dagar = (a: string, b: string) => dagnummer(b) - dagnummer(a) + 1;
    return (HEL_MANAD / dagar(forsta, sista)) * dagar(from, tom);
  });
  const delar = fordela(belopp, vikter);
  return new Map(manader.map((manad, i) => [manad, delar[i]!]));
}
