import { hittaDatum } from '../core/datum.ts';
import { slug } from '../core/id.ts';
import type { Datum } from '../core/schema.ts';

/** Words that say what kind of file it is, and nothing about who sent the bill. */
const ALLMANNA = new Set(
  ('faktura fakturor invoice kvitto receipt img image scan scanned skannad dokument document doc foto photo bild ' +
    'screenshot skarmbild whatsapp pxl dsc page sida kopia copy fil file underlag betald paid nr no').split(' '),
);

/** A date and a supplier, when the file name holds them. */
export function tolkaFilnamn(namn: string): { datum: Datum | null; leverantor: string | null } {
  const bas = namn.normalize('NFC').replace(/\.[^.]+$/, '').replace(/_|(?<=\p{L})-|-(?=\p{L})/gu, ' ');
  const [traff] = hittaDatum(bas);
  const utanDatum = traff ? `${bas.slice(0, traff.start)} ${bas.slice(traff.slut)}` : bas;
  const ord = utanDatum.split(/[\s,()-]+/).filter((o) => o && !/\d/.test(o) && !ALLMANNA.has(slug(o)));
  const leverantor = ord.join(' ');
  return {
    datum: traff?.datum ?? null,
    leverantor: leverantor.length >= 3 ? leverantor[0]!.toUpperCase() + leverantor.slice(1) : null,
  };
}

const somOrd = (text: string) =>
  ` ${text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

/** The longest known supplier that is mentioned as whole words. */
export function gissaLeverantor(text: string, kanda: string[]): string | null {
  const ord = somOrd(text);
  return (
    kanda.filter((l) => somOrd(l).trim().length >= 3 && ord.includes(somOrd(l))).toSorted((a, b) => b.length - a.length)[0] ?? null
  );
}
