import { arAv, manaderIAr } from './datum.ts';
import { fordela } from './fordela.ts';
import { periodisera } from './periodisera.ts';
import type { Data, Kostnad, Kostnadsdel, Manad, Ore } from './schema.ts';
import { laggIhop, summera, type Summa } from './summa.ts';

type Rad = { kostnad: Kostnad; del: Kostnadsdel; belopp: Ore; perManad: Map<Manad, Ore> };

export type Kostnadsar = {
  lopande: {
    alla: Summa;
    brukare: Summa;
    total: Summa;
    /** The share of `total` that comes from estimates. */
    uppskattat: Summa;
    manader: { manad: Manad; alla: Ore; brukare: Ore; total: Ore }[];
  };
  engang: Summa;
  kategorier: { kategori: string; lopande: Summa; engang: Summa }[];
  familjer: {
    familj: string;
    andelAlla: Ore;
    bruk: Summa;
    kostnadsandel: Ore;
    engang: Ore;
  }[];
};

/** Costs spread over their periods, seen from one calendar year. */
export function kostnaderUnderAr({ installningar, poster }: Data, ar: number): Kostnadsar {
  const { familjer, kategorier } = installningar;
  const manader = manaderIAr(ar);

  const rader: Rad[] = [];
  for (const kostnad of poster) {
    if (kostnad.typ !== 'kostnad') continue;
    if (arAv(kostnad.period.from) > ar || arAv(kostnad.period.tom) < ar) continue;
    for (const del of kostnad.delar) {
      const perManad = periodisera(del.belopp, kostnad.period);
      const belopp = manader.reduce((summa, m) => summa + (perManad.get(m) ?? 0), 0);
      rader.push({ kostnad, del, belopp, perManad });
    }
  }

  const lopande = rader.filter((r) => r.del.lopande);
  const engang = rader.filter((r) => !r.del.lopande);
  const paAlla = (r: Rad) => r.del.fallerPa === 'alla';
  const summa = (urval: Rad[]) => summera(urval.map((r) => [r.kostnad.id, r.belopp]));
  const perManad = (urval: Rad[], m: Manad) => urval.reduce((s, r) => s + (r.perManad.get(m) ?? 0), 0);

  const lopandeAlla = lopande.filter(paAlla);
  const lopandeBrukare = lopande.filter((r) => !paAlla(r));
  const alla = summa(lopandeAlla);
  const brukare = summa(lopandeBrukare);

  const delaPaBrukare = (urval: Rad[]) => {
    const bidrag = new Map(familjer.map((f) => [f.id, [] as [string, Ore][]]));
    for (const { kostnad, del, belopp } of urval) {
      if (del.fallerPa === 'alla') continue;
      const { brukare } = del.fallerPa;
      fordela(belopp, brukare.map(() => 1)).forEach((d, i) => bidrag.get(brukare[i]!)!.push([kostnad.id, d]));
    }
    return new Map([...bidrag].map(([familj, b]) => [familj, summera(b)]));
  };

  const andelar = familjer.map((f) => f.andel);
  const bruk = delaPaBrukare(lopandeBrukare);
  const andelAlla = fordela(alla.belopp, andelar);
  const engangBruk = delaPaBrukare(engang);
  const engangAlla = fordela(summa(engang.filter(paAlla)).belopp, andelar);

  return {
    lopande: {
      alla,
      brukare,
      total: laggIhop(alla, brukare),
      uppskattat: summa(lopande.filter((r) => r.kostnad.uppskattad)),
      manader: manader.map((manad) => {
        const a = perManad(lopandeAlla, manad);
        const b = perManad(lopandeBrukare, manad);
        return { manad, alla: a, brukare: b, total: a + b };
      }),
    },
    engang: summa(engang),
    kategorier: kategorier
      .map(({ id }) => ({
        kategori: id,
        lopande: summa(lopande.filter((r) => r.del.kategori === id)),
        engang: summa(engang.filter((r) => r.del.kategori === id)),
      }))
      .filter((k) => k.lopande.rader.length > 0 || k.engang.rader.length > 0),
    familjer: familjer.map(({ id }, i) => ({
      familj: id,
      andelAlla: andelAlla[i]!,
      bruk: bruk.get(id)!,
      kostnadsandel: andelAlla[i]! + bruk.get(id)!.belopp,
      engang: engangAlla[i]! + engangBruk.get(id)!.belopp,
    })),
  };
}
