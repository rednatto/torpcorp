import type { Data, Kostnad, Kostnadsdel, Ore } from './schema.ts';

export type Fel = { post?: string; text: string };

const MOMSSATSER = [0, 6, 12, 25];

/** True when the moms is not within 1 kr of 0, 6, 12 or 25% of the amount before moms. */
export function momsAvviker({ belopp, moms }: Pick<Kostnadsdel, 'belopp' | 'moms'>): boolean {
  const foreMoms = belopp - moms;
  return MOMSSATSER.every((sats) => Math.abs(moms * 100 - foreMoms * sats) > 100 * 100);
}

export const arUtlagg = (k: Kostnad): k is Kostnad & { betaldAv: { medlem: string } } =>
  !k.uppskattad && k.betaldAv !== 'kassan';

export const foreMoms = ({ belopp, moms }: { belopp: Ore; moms: Ore }): Ore => belopp - moms;

/** Cross-references that a schema for one file cannot see. Data with errors cannot be computed. */
export function kontrollera({ installningar, poster }: Data): Fel[] {
  const fel: Fel[] = [];
  const familjer = new Set(installningar.familjer.map((f) => f.id));
  const medlemmar = new Set(installningar.medlemmar.map((m) => m.id));
  const kategorier = new Set(installningar.kategorier.map((k) => k.id));
  const kravs = (finns: boolean, text: string, post?: string) => {
    if (!finns) fel.push(post === undefined ? { text } : { post, text });
  };

  for (const m of installningar.medlemmar) kravs(familjer.has(m.familj), `${m.namn} hör till en okänd familj: ${m.familj}`);
  for (const p of installningar.plan) kravs(medlemmar.has(p.medlem), `Planen har en okänd medlem: ${p.medlem}`);
  for (const b of installningar.bruksavgifter) kravs(familjer.has(b.familj), `Bruksavgift för okänd familj: ${b.familj}`);

  const sedda = new Set<string>();
  for (const post of poster) {
    kravs(!sedda.has(post.id), `Två poster har samma id: ${post.id}`, post.id);
    sedda.add(post.id);
    if (post.typ === 'inbetalning') kravs(medlemmar.has(post.medlem), `Okänd medlem: ${post.medlem}`, post.id);
    if (post.typ !== 'kostnad') continue;
    if (post.betaldAv !== 'kassan') {
      kravs(medlemmar.has(post.betaldAv.medlem), `Betald av okänd medlem: ${post.betaldAv.medlem}`, post.id);
    }
    for (const del of post.delar) {
      kravs(kategorier.has(del.kategori), `Okänd kategori: ${del.kategori}`, post.id);
      if (del.fallerPa === 'alla') continue;
      for (const f of del.fallerPa.brukare) kravs(familjer.has(f), `Faller på okänd familj: ${f}`, post.id);
    }
  }
  return fel;
}
