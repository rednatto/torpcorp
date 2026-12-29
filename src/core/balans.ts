import type { Kostnadsar } from './kostnadsar.ts';
import type { Installningar, Ore } from './schema.ts';

export type Tackning = { avgifter: Ore; kostnader: Ore; marginal: Ore; kvot: number | null };

export type Planbelopp = {
  /** Yearly amount per member id. */
  medlemmar: Record<string, Ore>;
  /** Yearly bruksavgift per family id. */
  bruksavgifter: Record<string, Ore>;
};

export type Familjebalans = {
  familj: string;
  plan: { avgifter: Ore; bruksavgift: Ore; total: Ore };
  kvot: number | null;
};

const kvot = (taljare: Ore, namnare: Ore) => (namnare === 0 ? null : taljare / namnare);

const tackning = (avgifter: Ore, kostnader: Ore): Tackning => ({
  avgifter,
  kostnader,
  marginal: avgifter - kostnader,
  kvot: kvot(avgifter, kostnader),
});

const summaAv = (belopp: Ore[]) => belopp.reduce((a, b) => a + b, 0);

/** Compares a year's contributions with a year's standing costs, in total and per family. */
export function jamfor({ familjer, medlemmar }: Installningar, kostnader: Kostnadsar, plan: Planbelopp) {
  const perFamilj = familjer.map((f, i): Familjebalans => {
    const avgifter = summaAv(medlemmar.filter((m) => m.familj === f.id).map((m) => plan.medlemmar[m.id] ?? 0));
    const bruksavgift = plan.bruksavgifter[f.id] ?? 0;
    const total = avgifter + bruksavgift;
    return {
      familj: f.id,
      plan: { avgifter, bruksavgift, total },
      kvot: kvot(total, kostnader.familjer[i]!.kostnadsandel),
    };
  });
  const avgifter = summaAv(perFamilj.map((f) => f.plan.avgifter));
  const bruksavgifter = summaAv(perFamilj.map((f) => f.plan.bruksavgift));
  return {
    tackning: tackning(avgifter, kostnader.lopande.alla.belopp),
    bruk: tackning(bruksavgifter, kostnader.lopande.brukare.belopp),
    totalt: tackning(avgifter + bruksavgifter, kostnader.lopande.total.belopp),
    perFamilj,
  };
}

/** How many months of standing costs a balance lasts; null when there are no standing costs. */
export const manaderBufferten = (saldo: Ore, kostnadPerAr: Ore): number | null =>
  kostnadPerAr > 0 ? (saldo * 12) / kostnadPerAr : null;
