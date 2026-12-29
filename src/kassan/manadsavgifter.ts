import { tolkaBelopp } from '../core/belopp.ts';
import { arAv, manadAv, sistaDagen } from '../core/datum.ts';
import { formateraOre } from '../core/format.ts';
import { ledigtId, slug } from '../core/id.ts';
import { inbetalningarUnderAr } from '../core/inbetalningar.ts';
import type { Data, Datum, Inbetalning, Manad, Ore } from '../core/schema.ts';

export type Avgiftsrad = {
  nyckel: string;
  slag: 'medlemsavgift' | 'bruksavgift';
  /** Who the amount is expected from: a member, or a family for bruksavgift. */
  namn: string;
  /** Who paid. For a bruksavgift, someone in the family. */
  medlem: string;
  /** Members to choose the payer from. */
  betalare: { id: string; namn: string }[];
  /** Already registered with a date in the month. */
  registrerat: Ore;
  /** Has paid for the month, or has nothing left to pay. */
  klar: boolean;
  /** Left to pay up to and including the month, with own outlays and earlier months counted. */
  kvar: Ore;
  vald: boolean;
  belopp: string;
};

/** Everyone the plan expects something from in the month. */
export function avgiftsrader(data: Data, manad: Manad): Avgiftsrad[] {
  const { medlemmar, familjer } = data.installningar;
  const lage = inbetalningarUnderAr(data, arAv(manad), manad);
  const inbetalningar = data.poster.filter((p) => p.typ === 'inbetalning');

  const rad = (
    slag: Avgiftsrad['slag'], id: string, namn: string, betalare: Avgiftsrad['betalare'],
    { manadsbelopp, kvar }: { manadsbelopp: Ore; kvar: Ore },
  ): Avgiftsrad[] => {
    if (manadsbelopp <= 0 || !betalare.length) return [];
    const egna = inbetalningar.filter((p) => p.slag === slag && betalare.some((b) => b.id === p.medlem));
    const registrerat = egna.filter((p) => manadAv(p.datum) === manad).reduce((summa, p) => summa + p.belopp, 0);
    const rest = manadsbelopp - registrerat;
    const senaste = egna.toSorted((a, b) => (a.datum < b.datum ? 1 : -1))[0];
    return [{
      nyckel: `${slag}-${id}`, slag, namn, betalare, registrerat, kvar,
      medlem: senaste?.medlem ?? betalare[0]!.id,
      klar: rest <= 0 || kvar <= 0,
      vald: false,
      belopp: rest > 0 ? formateraOre(rest, { alltidOre: true }) : '',
    }];
  };

  return [
    ...medlemmar.flatMap((m) => rad('medlemsavgift', m.id, m.namn, [m], lage.medlemmar.find((l) => l.medlem === m.id)!)),
    ...familjer.flatMap((f) =>
      rad('bruksavgift', f.id, f.namn, medlemmar.filter((m) => m.familj === f.id), lage.familjer.find((l) => l.familj === f.id)!),
    ),
  ];
}

/** One payment for each checked row. Throws with the names whose amounts cannot be read. */
export function avgiftsposter(rader: Avgiftsrad[], datum: Datum, data: Data): Inbetalning[] {
  const valda = rader.filter((r) => r.vald).map((r) => ({ ...r, ore: tolkaBelopp(r.belopp) }));
  const fel = valda.filter((r) => !r.ore);
  if (fel.length) throw new Error(`Skriv ett belopp för ${fel.map((r) => r.namn).join(', ')}`);
  const upptagna = data.poster.map((p) => p.id);
  return valda.map(({ slag, medlem, ore }) => {
    const id = ledigtId(`${datum}-${slug(`${slag}-${medlem}`)}`, upptagna);
    upptagna.push(id);
    return { typ: 'inbetalning', id, datum, medlem, belopp: ore!, slag };
  });
}

export const forvaltDatum = (manad: Manad, idag: Datum): Datum => (manadAv(idag) === manad ? idag : sistaDagen(manad));
