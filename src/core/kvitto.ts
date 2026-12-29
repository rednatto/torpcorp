import { z } from 'zod';
import { formateraKr } from './format.ts';
import { Datum, Ore } from './schema.ts';

/** What a member sends in. Members and categories are names, since Kvitto has no data of its own. */
export const Kvitto = z.strictObject({
  format: z.literal('torpkassa-kvitto'),
  version: z.literal(1),
  betaldAv: z.string().trim().min(1, 'Skriv vem som har betalat'),
  belopp: Ore.refine((b) => b !== 0, 'Beloppet är noll'),
  datum: Datum,
  kategori: z.string().trim(),
  leverantor: z.string().trim().default(''),
  notering: z.string().trim(),
  filer: z.array(z.strictObject({ namn: z.string(), sha256: z.string() })),
});
export type Kvitto = z.infer<typeof Kvitto>;

const AVDELARE = '--- Till Kassan, ändra inget nedanför den här raden ---';

/** A summary for people followed by the same data as JSON. The BOM makes mail apps show å, ä and ö. */
export function skrivKvittotext(k: Kvitto): string {
  const rader = [
    'Kvitto till torpkassan',
    '',
    `Betalt av: ${k.betaldAv}`,
    `Belopp: ${formateraKr(k.belopp)}`,
    `Datum: ${k.datum}`,
    `Kategori: ${k.kategori || '–'}`,
    `Inköpsställe: ${k.leverantor || '–'}`,
    `Gäller: ${k.notering || '–'}`,
    `Bilaga: ${k.filer.map((f) => f.namn).join(', ') || '–'}`,
  ];
  return `\ufeff${rader.join('\n')}\n\n${AVDELARE}\n${JSON.stringify(k, null, 2)}\n`;
}

/** Null when the text is something else than a receipt from Kvitto. */
export function tolkaKvittotext(text: string): Kvitto | null {
  const start = text.indexOf(AVDELARE);
  if (start < 0) return null;
  try {
    return Kvitto.parse(JSON.parse(text.slice(start + AVDELARE.length)));
  } catch {
    return null;
  }
}
