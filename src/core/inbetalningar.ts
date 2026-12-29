import { arAv, manadAv, manaderIAr, manaderMellan } from './datum.ts';
import { arUtlagg } from './kontroll.ts';
import { manadsbelopp, planensStart, summeraPlan, type Planrad } from './plan.ts';
import type { Data, Manad, Ore, Post } from './schema.ts';
import { summera, type Summa } from './summa.ts';

/** `kvar = ingaende + forvantatHittills − inbetalt − utlagg`; negative means credit. */
export type Betalningslage = {
  /** The monthly amount that applies in the last counted month. */
  manadsbelopp: Ore;
  /** Left to pay (or credit) from earlier years. */
  ingaende: Ore;
  forvantatHittills: Ore;
  forvantatHelar: Ore;
  inbetalt: Summa;
  utlagg: Summa;
  kvar: Ore;
};

export type Inbetalningsar = {
  planStart: Manad | null;
  medlemmar: ({ medlem: string } & Betalningslage)[];
  /** Bruksavgift, per family. */
  familjer: ({ familj: string } & Betalningslage)[];
};

/** What is expected, paid and left, counted up to and including `tillManad`. */
export function inbetalningarUnderAr(data: Data, ar: number, tillManad: Manad): Inbetalningsar {
  const { plan, bruksavgifter, medlemmar, familjer } = data.installningar;
  const planStart = planensStart(data.installningar);
  const forraAret: Manad = `${ar - 1}-12`;
  const tidigareTill = tillManad < forraAret ? tillManad : forraAret;

  const raknade = planStart
    ? data.poster.filter((p) => manadAv(p.datum) >= planStart && manadAv(p.datum) <= tillManad)
    : [];
  const familjFor = new Map(medlemmar.map((m) => [m.id, m.familj]));

  function lage(rader: Planrad[], inbetalt: Post[], utlagg: Post[]): Betalningslage {
    const belopp = (p: Post) => (p.typ === 'kostnad' ? p.total : p.belopp);
    const summa = (poster: Post[]) => summera(poster.map((p) => [p.id, belopp(p)]));
    const iAr = (p: Post) => arAv(p.datum) === ar;
    const tidigare = (p: Post) => arAv(p.datum) < ar;

    const ingaende =
      (planStart ? summeraPlan(rader, manaderMellan(planStart, tidigareTill)) : 0) -
      summa([...inbetalt, ...utlagg].filter(tidigare)).belopp;
    const forvantatHittills = summeraPlan(rader, manaderMellan(`${ar}-01`, tillManad));
    const inbetaltIAr = summa(inbetalt.filter(iAr));
    const utlaggIAr = summa(utlagg.filter(iAr));
    return {
      manadsbelopp: manadsbelopp(rader, tillManad),
      ingaende,
      forvantatHittills,
      forvantatHelar: summeraPlan(rader, manaderIAr(ar)),
      inbetalt: inbetaltIAr,
      utlagg: utlaggIAr,
      kvar: ingaende + forvantatHittills - inbetaltIAr.belopp - utlaggIAr.belopp,
    };
  }

  return {
    planStart,
    medlemmar: medlemmar.map(({ id }) => ({
      medlem: id,
      ...lage(
        plan.filter((p) => p.medlem === id),
        raknade.filter((p) => p.typ === 'inbetalning' && p.slag === 'medlemsavgift' && p.medlem === id),
        raknade.filter((p) => p.typ === 'kostnad' && arUtlagg(p) && p.betaldAv.medlem === id),
      ),
    })),
    familjer: familjer.map(({ id }) => ({
      familj: id,
      ...lage(
        bruksavgifter.filter((b) => b.familj === id),
        raknade.filter((p) => p.typ === 'inbetalning' && p.slag === 'bruksavgift' && familjFor.get(p.medlem) === id),
        [],
      ),
    })),
  };
}

/** The last month that counts for a year: the current month, or December for years that have passed. */
export function sistaRaknadeManad(ar: number, nuvarande: Manad): Manad {
  const december: Manad = `${ar}-12`;
  return nuvarande < december ? nuvarande : december;
}

