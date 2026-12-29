import { jamfor, manaderBufferten, type Tackning } from './balans.ts';
import { arAv, manadAv, manaderIAr } from './datum.ts';
import { formateraKr } from './format.ts';
import { inbetalningarUnderAr, sistaRaknadeManad, type Inbetalningsar } from './inbetalningar.ts';
import { kassaUnderAr, type Kassa } from './kassa.ts';
import { arUtlagg, momsAvviker, type Fel } from './kontroll.ts';
import { kostnaderUnderAr, type Kostnadsar } from './kostnadsar.ts';
import { planensStart, summeraPlan } from './plan.ts';
import type { Data, Manad, Ore } from './schema.ts';
import { MOMSGRANS, naraMomsgransen, skattUnderAr, type Skatt } from './skatt.ts';
import { summera, type Summa } from './summa.ts';

export type { Summa } from './summa.ts';

export type Familjerad = Kostnadsar['familjer'][number] & {
  plan: { avgifter: Ore; bruksavgift: Ore; total: Ore };
  /** Plan ÷ cost share. */
  kvot: number | null;
  /** Medlemsavgift, bruksavgift and own outlays during the year. */
  betalt: Summa;
};

export type Resultat = {
  ar: number;
  /** The last month counted as passed; the only input besides the files. */
  tillManad: Manad;
  lopande: Kostnadsar['lopande'];
  engang: Summa;
  kategorier: Kostnadsar['kategorier'];
  /** Contributions against standing costs on alla. */
  tackning: Tackning;
  /** Bruksavgifter against usage costs. */
  bruk: Tackning;
  familjer: Familjerad[];
  familjerTotalt: { andelAlla: Ore; bruk: Ore; kostnadsandel: Ore; plan: Ore; kvot: number | null; betalt: Ore; engang: Ore };
  inbetalningar: Inbetalningsar;
  kassa: Kassa | null;
  buffertManader: number | null;
  skatt: Skatt;
  varningar: Fel[];
};

/** Same result whatever order the files were read in. */
export const sortera = (data: Data): Data => ({
  ...data,
  poster: data.poster.toSorted((a, b) => {
    const [x, y] = [`${a.datum} ${a.id}`, `${b.datum} ${b.id}`];
    return x < y ? -1 : x > y ? 1 : 0;
  }),
});

/** Computes one calendar year. `nuvarandeManad` decides how much of the year is expected so far. */
export function berakna(osorterad: Data, ar: number, nuvarandeManad: Manad): Resultat {
  const data = sortera(osorterad);
  const { installningar, poster } = data;
  const tillManad = sistaRaknadeManad(ar, nuvarandeManad);
  const manader = manaderIAr(ar);

  const kostnader = kostnaderUnderAr(data, ar);
  const balans = jamfor(installningar, kostnader, {
    medlemmar: Object.fromEntries(
      installningar.medlemmar.map(({ id }) => [id, summeraPlan(installningar.plan.filter((p) => p.medlem === id), manader)]),
    ),
    bruksavgifter: Object.fromEntries(
      installningar.familjer.map(({ id }) => [id, summeraPlan(installningar.bruksavgifter.filter((b) => b.familj === id), manader)]),
    ),
  });

  const familjFor = new Map(installningar.medlemmar.map((m) => [m.id, m.familj]));
  const betaltAv = (familj: string) =>
    summera(
      poster.flatMap((p) => {
        if (arAv(p.datum) !== ar) return [];
        if (p.typ === 'inbetalning' && p.slag !== 'insats' && familjFor.get(p.medlem) === familj) return [[p.id, p.belopp]];
        if (p.typ === 'kostnad' && arUtlagg(p) && familjFor.get(p.betaldAv.medlem) === familj) return [[p.id, p.total]];
        return [];
      }),
    );
  const familjer = kostnader.familjer.map((f, i) => {
    const { plan, kvot } = balans.perFamilj[i]!;
    return { ...f, plan, kvot, betalt: betaltAv(f.familj) };
  });
  const totalt = (belopp: (f: Familjerad) => Ore) => familjer.reduce((s, f) => s + belopp(f), 0);

  const kassa = kassaUnderAr(data, ar);
  const skatt = skattUnderAr(data, ar);
  return {
    ar,
    tillManad,
    lopande: kostnader.lopande,
    engang: kostnader.engang,
    kategorier: kostnader.kategorier,
    tackning: balans.tackning,
    bruk: balans.bruk,
    familjer,
    familjerTotalt: {
      andelAlla: totalt((f) => f.andelAlla),
      bruk: totalt((f) => f.bruk.belopp),
      kostnadsandel: totalt((f) => f.kostnadsandel),
      plan: totalt((f) => f.plan.total),
      kvot: balans.totalt.kvot,
      betalt: totalt((f) => f.betalt.belopp),
      engang: totalt((f) => f.engang),
    },
    inbetalningar: inbetalningarUnderAr(data, ar, tillManad),
    kassa,
    buffertManader: kassa && manaderBufferten(kassa.utgaende, kostnader.lopande.total.belopp),
    skatt,
    varningar: varna(data, ar, skatt),
  };
}

function varna({ installningar, poster }: Data, ar: number, skatt: Skatt): Fel[] {
  const varningar: Fel[] = [];
  const { datum: saldodatum } = installningar.ingaendeSaldo;
  const planStart = planensStart(installningar);
  for (const post of poster) {
    if (arAv(post.datum) !== ar) continue;
    if (post.typ === 'kostnad') {
      for (const del of post.delar.filter(momsAvviker)) {
        varningar.push({
          post: post.id,
          text: `Momsen ${formateraKr(del.moms)} på ${formateraKr(del.belopp - del.moms)} motsvarar inte 0, 6, 12 eller 25 %.`,
        });
      }
      if (post.uppskattad) continue;
    }
    const iKassan = post.typ !== 'kostnad' || post.betaldAv === 'kassan';
    if (iKassan && post.datum < saldodatum) {
      varningar.push({ post: post.id, text: `Posten är från före ingående saldo (${saldodatum}) och räknas inte i kassan.` });
    }
    const motPlanen = post.typ === 'inbetalning' ? post.slag !== 'insats' : post.typ === 'kostnad' && arUtlagg(post);
    if (planStart && motPlanen && manadAv(post.datum) < planStart) {
      varningar.push({ post: post.id, text: `Posten är från före planens första månad (${planStart}) och räknas inte av mot planen.` });
    }
  }
  if (naraMomsgransen(skatt.forsaljning)) {
    varningar.push({
      text: `Försäljningen före moms är ${formateraKr(skatt.forsaljning)}. Gränsen för momsbefrielse är ${formateraKr(MOMSGRANS)} per år.`,
    });
  }
  return varningar;
}

/** Every year that has something to report, up to the current one. */
export function arMedData({ installningar, poster }: Data, nuvarandeManad: Manad): number[] {
  const nu = arAv(nuvarandeManad);
  const ar = [arAv(installningar.ingaendeSaldo.datum), nu];
  const planStart = planensStart(installningar);
  if (planStart) ar.push(arAv(planStart));
  for (const p of poster) ar.push(arAv(p.datum), ...(p.typ === 'kostnad' ? [arAv(p.period.from)] : []));
  const forsta = Math.min(...ar);
  return Array.from({ length: nu - forsta + 1 }, (_, i) => forsta + i);
}
