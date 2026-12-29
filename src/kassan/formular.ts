import { tolkaBelopp } from '../core/belopp.ts';
import { fordela } from '../core/fordela.ts';
import { formateraOre } from '../core/format.ts';
import type { Kvitto } from '../core/kvitto.ts';
import { beskrivFel } from '../core/mapp.ts';
import { kostnadsrubrik } from '../core/rubrik.ts';
import {
  Kostnad,
  type Data,
  type Datum,
  type Installningar,
  type Kostnadsdel,
  type Ore,
  type Skattekoppling,
  type Underlag,
} from '../core/schema.ts';
import { ledigtId, slug } from '../core/id.ts';
import { OVRIGT } from '../core/standardkategorier.ts';
import type { Innehall } from './hitta-belopp.ts';
import { enDag, periodRunt, periodtypFor, type Periodtyp } from './period.ts';

export type Radformular = {
  belopp: string;
  moms: string;
  kategori: string;
  fallerPa: 'alla' | 'brukare';
  brukare: string[];
  lopande: boolean;
  skattekoppling: Skattekoppling;
};

/** What the bill dialog holds while it is being filled in. Amounts are text as typed. */
export type Kostnadsformular = {
  leverantor: string;
  notering: string;
  datum: string;
  periodtyp: Periodtyp;
  from: string;
  tom: string;
  /** Member id, empty for the pot, or `OKAND` until someone has been chosen. */
  betaldAv: string;
  uppskattad: boolean;
  total: string;
  /** Moms on each row, or as one sum that is spread proportionally over the rows. */
  momslage: 'rad' | 'summa';
  momssumma: string;
  /** Whether the row amounts include moms. */
  inklMoms: boolean;
  /** A single row takes the whole total and all of the moms, so its own amounts are not used. */
  rader: Radformular[];
};

export const OKAND = '?';

const text = (ore: Ore) => formateraOre(ore, { alltidOre: true });

export const nyRad = (andringar: Partial<Radformular> = {}): Radformular => ({
  belopp: '',
  moms: '',
  kategori: OVRIGT.id,
  fallerPa: 'alla',
  brukare: [],
  lopande: true,
  skattekoppling: 'oklart',
  ...andringar,
});

/** A row that falls on the families that pay a bruksavgift, or on everyone when there are none. */
export function brukarrad(installningar: Installningar, andringar: Partial<Radformular> = {}): Radformular {
  const brukare = [...new Set(installningar.bruksavgifter.filter((b) => b.manadsbelopp > 0).map((b) => b.familj))];
  return nyRad({ ...(brukare.length > 0 && { fallerPa: 'brukare', brukare }), ...andringar });
}

/** The second row is for usage, since that is the usual reason to split a bill. */
export function laggTillRad(f: Kostnadsformular, installningar: Installningar): void {
  const { kategori, skattekoppling } = f.rader.at(-1)!;
  if (f.rader.length === 1) {
    Object.assign(f.rader[0]!, { belopp: '', moms: '' });
    f.rader.push(brukarrad(installningar, { kategori, skattekoppling }));
  } else f.rader.push(nyRad({ kategori, skattekoppling }));
}


/** A single row that is left takes over the moms of all rows, as it does the total. */
export function taBortRad(f: Kostnadsformular, i: number): void {
  if (f.rader.length === 2 && f.momslage === 'rad') {
    const moms = f.rader.reduce((summa, r) => summa + (tolkaBelopp(r.moms) ?? 0), 0);
    Object.assign(f, { momslage: 'summa', momssumma: moms ? text(moms) : '' });
  }
  f.rader.splice(i, 1);
}

export function tomtFormular(idag: Datum): Kostnadsformular {
  return {
    leverantor: '',
    notering: '',
    datum: idag,
    periodtyp: 'manad',
    ...periodRunt('manad', idag),
    betaldAv: '',
    uppskattad: false,
    total: '',
    momslage: 'summa',
    momssumma: '',
    inklMoms: false,
    rader: [nyRad()],
  };
}

const lika = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'sv', { sensitivity: 'accent' }) === 0;

export function formularFranKvitto(k: Kvitto, { installningar, poster }: Data): Kostnadsformular {
  const { medlemmar, kategorier } = installningar;
  const medlem = medlemmar.filter((m) => lika(m.namn, k.betaldAv));
  const kategori = kategorier.find((x) => lika(x.namn, k.kategori) || lika(x.id, k.kategori));
  const formular: Kostnadsformular = {
    ...tomtFormular(k.datum),
    leverantor: k.leverantor,
    notering: k.notering || (k.leverantor ? '' : k.kategori || 'Utlägg'),
    periodtyp: 'egen',
    ...enDag(k.datum),
    betaldAv: medlem.length === 1 ? medlem[0]!.id : OKAND,
    total: text(k.belopp),
  };
  const forifyllt = forifyll(formular, poster);
  return {
    ...forifyllt,
    rader: forifyllt.rader
      .slice(0, 1)
      .map((r) => ({ ...r, kategori: kategori?.id ?? r.kategori })),
  };
}

const radFran = (d: Kostnadsdel): Radformular => ({
  belopp: text(d.belopp),
  moms: text(d.moms),
  kategori: d.kategori,
  fallerPa: d.fallerPa === 'alla' ? 'alla' : 'brukare',
  brukare: d.fallerPa === 'alla' ? [] : [...d.fallerPa.brukare],
  lopande: d.lopande,
  skattekoppling: d.skattekoppling,
});

export function formularFranKostnad(k: Kostnad): Kostnadsformular {
  return {
    leverantor: k.leverantor,
    notering: k.notering ?? '',
    datum: k.datum,
    periodtyp: periodtypFor(k.period),
    ...k.period,
    betaldAv: k.betaldAv === 'kassan' ? '' : k.betaldAv.medlem,
    uppskattad: k.uppskattad,
    total: text(k.total),
    momslage: k.delar.length > 1 ? 'rad' : 'summa',
    momssumma: k.delar.length > 1 || !k.delar[0]!.moms ? '' : text(k.delar[0]!.moms),
    inklMoms: true,
    rader: k.delar.map(radFran),
  };
}

/** Fills in everything but the amounts from the latest bill from the same supplier. */
export function forifyll(f: Kostnadsformular, poster: Data['poster']): Kostnadsformular {
  if (!f.leverantor.trim()) return f;
  const forra = poster
    .filter((p) => p.typ === 'kostnad')
    .filter((k) => lika(k.leverantor, f.leverantor))
    .toSorted((a, b) => (a.datum < b.datum ? 1 : -1))[0];
  if (!forra) return f;
  const antal = Math.max(forra.delar.length, f.rader.findLastIndex((r) => r.belopp || r.moms) + 1);
  return {
    ...f,
    rader: Array.from({ length: antal }, (_, i) => {
      const { belopp, moms } = f.rader[i] ?? nyRad();
      const mall = forra.delar[i];
      return mall ? { ...radFran(mall), belopp, moms } : (f.rader[i] ?? nyRad());
    }),
  };
}

export type Tolkning = {
  /** Total − sum of the rows, or null until all amounts can be read. */
  differens: Ore | null;
  /** Amount and moms per row including moms; null for rows without an amount. */
  belopp: ({ belopp: Ore; moms: Ore } | null)[];
  fel: string[];
  /** Set only when the bill can be saved. */
  kostnad: Kostnad | null;
};

/** Reads the form. The bill can be saved only when the rows add up to the total. */
export function tolkaFormular(
  f: Kostnadsformular,
  fast: { id: string; underlag: Underlag[] },
): Tolkning {
  const fel: string[] = [];
  const las = (varde: string, namn: string): Ore | null => {
    const ore = tolkaBelopp(varde);
    if (ore === null) fel.push(varde.trim() ? `${namn}: ”${varde}” är inget belopp` : `${namn} saknas`);
    return ore;
  };

  const total = las(f.total, 'Total');
  const enRad = f.rader.length === 1;
  const rader = f.rader.map((r, i) => {
    if (enRad) return { belopp: total, moms: 0 };
    if (!r.belopp.trim() && !r.moms.trim()) return null;
    const namn = `Rad ${i + 1}`;
    return {
      belopp: las(r.belopp, `${namn}, belopp`),
      moms: f.momslage === 'rad' && r.moms.trim() ? las(r.moms, `${namn}, moms`) : 0,
    };
  });
  const momssumma = (enRad || f.momslage === 'summa') && f.momssumma.trim() ? las(f.momssumma, 'Moms') : 0;
  if (rader.every((r) => r === null)) fel.push('Skriv minst ett belopp på en rad');

  const belopp: Tolkning['belopp'] = rader.map(() => null);
  let differens: Ore | null = null;
  const ifyllda = rader.flatMap((r, i) => (r ? [{ i, belopp: r.belopp, moms: r.moms }] : []));
  if (momssumma !== null && ifyllda.every((r) => r.belopp !== null && r.moms !== null)) {
    const rena = ifyllda as { i: number; belopp: Ore; moms: Ore }[];
    const vikter = rena.map((r) => r.belopp);
    const gar = momssumma === 0 || vikter.reduce((a, b) => a + b, 0) !== 0;
    if (!gar && rena.length) fel.push('Momsen går inte att fördela på rader som blir noll');
    const fordelad = gar ? fordela(momssumma, vikter) : vikter.map(() => 0);
    rena.forEach((r, n) => {
      const moms = r.moms + fordelad[n]!;
      belopp[r.i] = { belopp: enRad || f.inklMoms ? r.belopp : r.belopp + moms, moms };
    });
    if (total !== null) differens = total - belopp.reduce((s, b) => s + (b?.belopp ?? 0), 0);
  }

  belopp.forEach((b, i) => {
    if (!b) return;
    const rad = f.rader[i]!;
    if (rad.fallerPa === 'brukare' && !rad.brukare.length) fel.push(`${enRad ? '' : `Rad ${i + 1}: `}Välj vilka familjer kostnaden faller på`);
  });
  if (!f.leverantor.trim() && !f.notering.trim()) fel.push('Skriv leverantör eller vad det gäller');
  if (f.betaldAv === OKAND) fel.push('Välj vem som har betalat');
  if (!f.datum) fel.push('Datum saknas');
  if (!f.from || !f.tom) fel.push('Period saknas');
  if (differens) fel.push(`Raderna skiljer ${formateraOre(differens)} kr från totalen`);
  if (fel.length || total === null) return { differens, belopp, fel, kostnad: null };

  const svar = Kostnad.safeParse({
    typ: 'kostnad',
    id: fast.id,
    leverantor: f.leverantor.trim(),
    ...(f.notering.trim() && { notering: f.notering.trim() }),
    datum: f.datum,
    period: { from: f.from, tom: f.tom },
    betaldAv: f.betaldAv ? { medlem: f.betaldAv } : 'kassan',
    uppskattad: f.uppskattad,
    total,
    underlag: fast.underlag,
    delar: belopp.flatMap((b, i) => {
      const rad = f.rader[i]!;
      return b
        ? [
            {
              ...b,
              kategori: rad.kategori,
              fallerPa: rad.fallerPa === 'alla' ? 'alla' : { brukare: [...rad.brukare] },
              lopande: rad.lopande,
              skattekoppling: rad.skattekoppling,
            },
          ]
        : [];
    }),
  });
  if (svar.success) return { differens, belopp, fel, kostnad: svar.data };
  return { differens, belopp, fel: beskrivFel(svar.error), kostnad: null };
}

export const kostnadsId = (f: Kostnadsformular, poster: Data['poster']): string =>
  ledigtId(`${f.datum}-${slug(f.leverantor || kostnadsrubrik(f))}`, poster.map((p) => p.id));

/** Changes the date paid, and the period with it if that is still the one around the old date. */
export function bytDatum(f: Kostnadsformular, datum: Datum): void {
  if (f.periodtyp !== 'egen' && f.datum && periodRunt(f.periodtyp, f.datum).from === f.from) {
    Object.assign(f, periodRunt(f.periodtyp, datum));
  }
  f.datum = datum;
}

/** The amount fields, in the order they are filled when clicking amounts in a bill. */
export type Beloppsfalt = 'total' | 'momssumma' | `${number}.${'belopp' | 'moms'}`;

export type Falt = Beloppsfalt | 'leverantor' | 'datum' | 'from' | 'tom';

export const beloppsfalt = (f: Kostnadsformular): Beloppsfalt[] => [
  'total',
  ...(f.rader.length === 1 ? [] : f.rader).flatMap((_, i): Beloppsfalt[] => (f.momslage === 'rad' ? [`${i}.belopp`, `${i}.moms`] : [`${i}.belopp`])),
  ...(f.rader.length === 1 || f.momslage === 'summa' ? (['momssumma'] as const) : []),
];

/** Writes an amount in a field and returns the next one, or null after the last. */
export function fyllFalt(f: Kostnadsformular, falt: Beloppsfalt, ore: Ore): Beloppsfalt | null {
  if (falt === 'total' || falt === 'momssumma') f[falt] = text(ore);
  else {
    const [rad, del] = falt.split('.') as [string, 'belopp' | 'moms'];
    f.rader[Number(rad)]![del] = text(ore);
  }
  const alla = beloppsfalt(f);
  return alla[alla.indexOf(falt) + 1] ?? null;
}

/**
 * Puts something picked from the bill where it belongs and returns the field that comes next.
 * Undefined, and no change, when it does not fit in the chosen field.
 */
export function fyllFranUnderlag(f: Kostnadsformular, falt: Falt, plockat: Innehall): Falt | null | undefined {
  const { text, ore, saker, datum } = plockat;
  if (datum) {
    if (falt === 'from' || falt === 'tom') {
      f[falt] = datum;
      return falt === 'from' ? 'tom' : 'total';
    }
    bytDatum(f, datum);
    return falt === 'datum' ? 'total' : falt;
  }
  const textfalt = falt === 'leverantor' || falt === 'datum' || falt === 'from' || falt === 'tom';
  if (ore !== undefined && (!textfalt || saker)) return fyllFalt(f, textfalt ? 'total' : falt, ore);
  if (falt !== 'leverantor' || ore !== undefined || !text.trim()) return undefined;
  f.leverantor = text.trim();
  return 'total';
}
