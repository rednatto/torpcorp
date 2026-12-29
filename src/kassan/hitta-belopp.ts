import { tolkaBelopp } from '../core/belopp.ts';
import { hittaDatum } from '../core/datum.ts';
import type { Datum, Ore } from '../core/schema.ts';

/** A piece of text on a page. `y` is the top edge, growing downwards. */
export type Textbit = { str: string; x: number; y: number; width: number; height: number };
export type Beloppsruta = Omit<Textbit, 'str'> & {
  ore: Ore;
  /** Has decimals or a currency, so it is not a year, a quantity or a reference number. */
  saker: boolean;
};

const BELOPP =
  /(?<![\p{L}\d.,:/-])(?:[-\u2212\u2013] ?)?(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:,\d{2})?(?:-(?![\p{L}\d]))?(?!\d|[.,:/-]\d| ?%)(?: ?(?:kr|SEK)(?!\p{L})|:-)?/giu;

/** Something that can be picked from a bill: an amount, a date, or just text. */
export type Innehall = { text: string; ore?: Ore; saker?: boolean; datum?: Datum };
export type Traff = Innehall & Omit<Textbit, 'str'>;

function delaIRader(bitar: Textbit[]): Textbit[][] {
  const rader: Textbit[][] = [];
  for (const bit of bitar.filter((b) => b.str.trim()).toSorted((a, b) => a.y - b.y)) {
    const rad = rader.at(-1);
    if (rad && Math.abs(rad[0]!.y + rad[0]!.height - bit.y - bit.height) < bit.height / 2) rad.push(bit);
    else rader.push([bit]);
  }
  return rader;
}

/** Amounts, dates and text on a page, also when the PDF has split them into several pieces. */
export const hittaTraffar = (bitar: Textbit[]): Traff[] => delaIRader(bitar).flatMap(traffarPaRad);

export const hittaBelopp = (bitar: Textbit[]): Beloppsruta[] =>
  hittaTraffar(bitar).flatMap(({ text: _, ore, saker = false, ...lage }) => (ore === undefined ? [] : [{ ...lage, ore, saker }]));

/** PDF.js gives the width of a piece of text but not of its characters, so they are estimated. */
const teckenbredd = (tecken: string): number =>
  /[\s.,:;'|!iljt-]/.test(tecken) ? 0.5 : /[mwMWÅÄÖA-HK-Z%@&]/.test(tecken) ? 1.35 : 1;

function traffarPaRad(rad: Textbit[]): Traff[] {
  let text = '';
  /** The horizontal extent of each character in `text`. */
  const lagen: [vanster: number, hoger: number][] = [];
  let slut = -Infinity;
  for (const bit of rad.toSorted((a, b) => a.x - b.x)) {
    const lucka = bit.x - slut;
    if (text && lucka > bit.height * 0.15) {
      // A wide gap is a new column, and an amount never spans two columns.
      text += lucka > bit.height * 0.8 ? '\t' : ' ';
      lagen.push([slut, bit.x]);
    }
    const bredder = Array.from({ length: bit.str.length }, (_, i) => teckenbredd(bit.str[i]!));
    const skala = bit.width / bredder.reduce((a, b) => a + b, 0);
    let x = bit.x;
    for (const bredd of bredder) lagen.push([x, (x += bredd * skala)]);
    text += bit.str.replace(/[\u00a0\u2007\u2009\u202f]/g, ' ');
    slut = bit.x + bit.width;
  }
  const { y, height } = rad[0]!;
  const ruta = (start: number, slut: number, innehall: Omit<Innehall, 'text'>): Traff => {
    const x = lagen[start]![0];
    return { text: text.slice(start, slut).trim(), ...innehall, x, y, width: lagen[slut - 1]![1] - x, height };
  };
  const datum = hittaDatum(text);
  const belopp = [...text.matchAll(BELOPP)].flatMap((traff) => {
    const [start, slut] = [traff.index, traff.index + traff[0].length];
    const ore = tolkaBelopp(traff[0]);
    if (ore === null || datum.some((d) => start < d.slut && slut > d.start)) return [];
    return [ruta(start, slut, { ore, saker: /,\d{2}|kr|sek|:-/i.test(traff[0]) })];
  });
  const kolumner = [...text.matchAll(/[^\t]+/g)].map((k) => ruta(k.index, k.index + k[0].length, {}));
  return [...datum.map((d) => ruta(d.start, d.slut, { datum: d.datum })), ...belopp, ...kolumner];
}

const ligger = (r: Omit<Textbit, 'str'>, x: number, y: number, m: number) =>
  x >= r.x - m && x <= r.x + r.width + m && y >= r.y - m && y <= r.y + r.height + m;

/** What is at a point, with a few pixels to spare. Dates and amounts come before the text around them. */
export const traffVid = (traffar: Traff[], x: number, y: number, marginal = 4): Traff | undefined =>
  traffar.find((t) => (t.datum || t.ore !== undefined) && ligger(t, x, y, marginal)) ??
  traffar.find((t) => ligger(t, x, y, marginal));

/** The amount at a point, with a few pixels to spare. */
export const beloppVid = (rutor: Beloppsruta[], x: number, y: number, marginal = 4): Beloppsruta | undefined =>
  rutor.find((r) => ligger(r, x, y, marginal));
