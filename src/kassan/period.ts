import { arAv, manadPlus, sistaDagen } from '../core/datum.ts';
import type { Datum, Period } from '../core/schema.ts';

export type Periodtyp = 'manad' | 'kvartal' | 'ar' | 'egen';

const LANGD = { manad: 1, kvartal: 3, ar: 12 } as const;

/** The whole month, quarter or year that contains the day, moved by a number of periods. */
export function periodRunt(typ: Exclude<Periodtyp, 'egen'>, datum: Datum, steg = 0): Period {
  const langd = LANGD[typ];
  const manad = Number(datum.slice(5, 7)) - 1;
  const forsta = manadPlus(`${arAv(datum)}-01`, manad - (manad % langd) + steg * langd);
  return { from: `${forsta}-01`, tom: sistaDagen(manadPlus(forsta, langd - 1)) };
}

export function periodtypFor({ from, tom }: Period): Periodtyp {
  for (const typ of ['manad', 'kvartal', 'ar'] as const) {
    const hel = periodRunt(typ, from);
    if (hel.from === from && hel.tom === tom) return typ;
  }
  return 'egen';
}

export const enDag = (datum: Datum): Period => ({ from: datum, tom: datum });
