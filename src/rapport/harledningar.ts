import { formateraKr } from '../core/format.ts';
import type { Ore } from '../core/schema.ts';
import type { Summa } from '../core/summa.ts';
import { html, type Html } from './html.ts';

/** One line behind a total: a post, or another figure with an optional link of its own. */
export type Rad = { post: string; belopp: Ore } | { text: string; belopp: Ore; lank?: string };

export type Harledning = { id: string; titel: string; belopp: Ore; rader: Rad[] };

export const minus = (summa: Summa): Rad[] => summa.rader.map((r) => ({ ...r, belopp: -r.belopp }));

/** Hands out links from totals to the lines they are made of. */
export class Harledningar {
  readonly alla: Harledning[] = [];

  id(titel: string, rader: Rad[]): string {
    const nyckel = JSON.stringify(rader);
    const finns = this.alla.find((h) => h.titel === titel && JSON.stringify(h.rader) === nyckel);
    if (finns) return finns.id;
    const id = `summa-${this.alla.length + 1}`;
    this.alla.push({ id, titel, belopp: rader.reduce((s, r) => s + r.belopp, 0), rader });
    return id;
  }

  /** The amount as a link; plain text when nothing lies behind it. */
  belopp(titel: string, rader: Rad[]): Html {
    const belopp = rader.reduce((s, r) => s + r.belopp, 0);
    if (rader.length === 0) return html`${formateraKr(belopp)}`;
    return html`<a href="#${this.id(titel, rader)}">${formateraKr(belopp)}</a>`;
  }

  summa(titel: string, summa: Summa): Html {
    return this.belopp(titel, summa.rader);
  }
}
