import { tolkaBelopp } from '../core/belopp.ts';
import type { Ore } from '../core/schema.ts';

/** A piece of text on a page. `y` is the top edge, growing downwards. */
export type Textbit = { str: string; x: number; y: number; width: number; height: number };
export type Beloppsruta = Omit<Textbit, 'str'> & {
  ore: Ore;
  /** Has decimals or a currency, so it is not a year, a quantity or a reference number. */
  saker: boolean;
};

const BELOPP =
  /(?<![\p{L}\d.,:/-])(?:[-\u2212\u2013] ?)?(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:,\d{2})?(?:-(?![\p{L}\d]))?(?!\d|[.,:/-]\d| ?%)(?: ?(?:kr|SEK)(?!\p{L})|:-)?/giu;

/** Finds the amounts on a page, also when the PDF has split one amount into several pieces of text. */
export function hittaBelopp(bitar: Textbit[]): Beloppsruta[] {
  const rader: Textbit[][] = [];
  for (const bit of bitar.filter((b) => b.str.trim()).toSorted((a, b) => a.y - b.y)) {
    const rad = rader.at(-1);
    if (rad && Math.abs(rad[0]!.y + rad[0]!.height - bit.y - bit.height) < bit.height / 2) rad.push(bit);
    else rader.push([bit]);
  }
  return rader.flatMap(beloppPaRad);
}

/** PDF.js gives the width of a piece of text but not of its characters, so they are estimated. */
const teckenbredd = (tecken: string): number =>
  /[\s.,:;'|!iljt-]/.test(tecken) ? 0.5 : /[mwMWÅÄÖA-HK-Z%@&]/.test(tecken) ? 1.35 : 1;

function beloppPaRad(rad: Textbit[]): Beloppsruta[] {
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
  return [...text.matchAll(BELOPP)].flatMap((traff) => {
    const ore = tolkaBelopp(traff[0]);
    if (ore === null) return [];
    const x = lagen[traff.index]![0];
    const hoger = lagen[traff.index + traff[0].length - 1]![1];
    return [{ ore, x, y, width: hoger - x, height, saker: /,\d{2}|kr|sek|:-/i.test(traff[0]) }];
  });
}

/** The amount at a point, with a few pixels to spare. */
export function beloppVid(rutor: Beloppsruta[], x: number, y: number, marginal = 4): Beloppsruta | undefined {
  return rutor.find(
    (r) => x >= r.x - marginal && x <= r.x + r.width + marginal && y >= r.y - marginal && y <= r.y + r.height + marginal,
  );
}
