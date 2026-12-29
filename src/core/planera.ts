import { jamfor, manaderBufferten } from './balans.ts';
import { arAv } from './datum.ts';
import { kassaUnderAr } from './kassa.ts';
import { kostnaderUnderAr } from './kostnadsar.ts';
import type { Data, Installningar, Manad, Ore } from './schema.ts';

/** Monthly amounts being tried out, per member and per family. */
export type Utkast = { medlemmar: Record<string, Ore>; bruksavgifter: Record<string, Ore> };

const ganger12 = (belopp: Record<string, Ore>) =>
  Object.fromEntries(Object.entries(belopp).map(([id, ore]) => [id, ore * 12]));

/** Twelve months of the draft against the standing costs of a chosen year. */
export function planera(data: Data, kostnadsar: number, utkast: Utkast, nuvarandeManad: Manad) {
  const kostnader = kostnaderUnderAr(data, kostnadsar);
  const { tackning, bruk, totalt, perFamilj } = jamfor(data.installningar, kostnader, {
    medlemmar: ganger12(utkast.medlemmar),
    bruksavgifter: ganger12(utkast.bruksavgifter),
  });
  const saldo = kassaUnderAr(data, arAv(nuvarandeManad))?.utgaende ?? null;
  return {
    tackning,
    bruk,
    familjer: perFamilj.map((f, i) => ({ ...f, kostnadsandel: kostnader.familjer[i]!.kostnadsandel })),
    uppskattat: kostnader.lopande.uppskattat.belopp,
    buffertPerAr: totalt.marginal,
    saldo,
    buffertManader: saldo === null ? null : manaderBufferten(saldo, kostnader.lopande.total.belopp),
    /** Reference when setting the bruksavgift: the usage of the year before, ÷ 12. */
    brukManadForegaendeAr: Object.fromEntries(
      kostnaderUnderAr(data, kostnadsar - 1).familjer.map((f) => [f.familj, Math.round(f.bruk.belopp / 12)]),
    ),
  };
}

/** Saves a draft as the plan from a month on. Months before it are left as they were. */
export function anvandUtkast(installningar: Installningar, utkast: Utkast, from: Manad): Installningar {
  const tidigare = <T extends { from: Manad }>(rader: T[]) => rader.filter((r) => r.from < from);
  return {
    ...installningar,
    plan: [
      ...tidigare(installningar.plan),
      ...installningar.medlemmar.map(({ id }) => ({ medlem: id, manadsbelopp: utkast.medlemmar[id] ?? 0, from })),
    ],
    bruksavgifter: [
      ...tidigare(installningar.bruksavgifter),
      ...installningar.familjer.map(({ id }) => ({ familj: id, manadsbelopp: utkast.bruksavgifter[id] ?? 0, from })),
    ],
  };
}
