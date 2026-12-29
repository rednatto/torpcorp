import type { Resultat } from '../core/berakna.ts';
import { kostnadsrubrik } from '../core/rubrik.ts';
import type { Data, Manad, Post } from '../core/schema.ts';
import { Harledningar } from './harledningar.ts';
import { html, type Html } from './html.ts';

const MANADER = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const manadsnamn = (manad: Manad): string => `${MANADER[Number(manad.slice(5)) - 1]} ${manad.slice(0, 4)}`;

export const SLAG = { medlemsavgift: 'Medlemsavgift', bruksavgift: 'Bruksavgift', insats: 'Insats' } as const;
export const KOPPLING = { medlemsverksamhet: 'Medlemsverksamhet', skog: 'Skog', oklart: 'Oklart' } as const;

/** Lookups and link bookkeeping shared by the pages. */
export class Sammanhang {
  readonly data: Data;
  readonly r: Resultat;
  readonly h = new Harledningar();
  readonly #poster: Map<string, Post>;
  readonly #familjer: Map<string, string>;
  readonly #medlemmar: Map<string, string>;
  readonly #kategorier: Map<string, string>;

  constructor(data: Data, r: Resultat) {
    this.data = data;
    this.r = r;
    this.#poster = new Map(data.poster.map((p) => [p.id, p]));
    const namn = (rader: { id: string; namn: string }[]) => new Map(rader.map((x) => [x.id, x.namn]));
    this.#familjer = namn(data.installningar.familjer);
    this.#medlemmar = namn(data.installningar.medlemmar);
    this.#kategorier = namn(data.installningar.kategorier);
  }

  post = (id: string): Post => this.#poster.get(id)!;
  familj = (id: string): string => this.#familjer.get(id) ?? id;
  medlem = (id: string): string => this.#medlemmar.get(id) ?? id;
  kategori = (id: string): string => this.#kategorier.get(id) ?? id;

  rubrik(post: Post): string {
    if (post.typ === 'kostnad') return kostnadsrubrik(post);
    if (post.typ === 'intakt') return post.beskrivning;
    return `${SLAG[post.slag]}, ${this.medlem(post.medlem)}`;
  }
}

/** The first column names the row; the rest hold numbers. */
export const tabell = (kolumner: string[], rader: Html[], fot?: Html): Html => html`
<div class="tabell"><table>
<thead><tr>${kolumner.map((k, i) => (i === 0 ? html`<th scope="col">${k}</th>` : html`<th scope="col" class="n">${k}</th>`))}</tr></thead>
<tbody>${rader}</tbody>${fot && html`<tfoot>${fot}</tfoot>`}
</table></div>`;

export const rad = (namn: Html | string, ...tal: (Html | string)[]): Html =>
  html`<tr><th scope="row">${namn}</th>${tal.map((t) => html`<td class="n">${t}</td>`)}</tr>`;
