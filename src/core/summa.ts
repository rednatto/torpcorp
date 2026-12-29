import type { Ore } from './schema.ts';

/** A total together with what each post contributes to it. */
export type Summa = { belopp: Ore; rader: { post: string; belopp: Ore }[] };

export function summera(bidrag: Iterable<readonly [post: string, belopp: Ore]>): Summa {
  const perPost = new Map<string, Ore>();
  let summa = 0;
  for (const [post, belopp] of bidrag) {
    if (belopp === 0) continue;
    summa += belopp;
    perPost.set(post, (perPost.get(post) ?? 0) + belopp);
  }
  return { belopp: summa, rader: [...perPost].map(([post, belopp]) => ({ post, belopp })) };
}

export const laggIhop = (...summor: Summa[]): Summa =>
  summera(summor.flatMap((s) => s.rader.map((r) => [r.post, r.belopp] as const)));
