import { formateraKr } from '../core/format.ts';
import type { Ore } from '../core/schema.ts';
import { MOMSGRANS, naraMomsgransen, type Skatt } from '../core/skatt.ts';
import { laggIhop } from '../core/summa.ts';
import { html, type Html } from './html.ts';
import { KOPPLING, rad, SLAG, tabell, type Sammanhang } from './sammanhang.ts';

const KALLOR = [
  ['Deklarera och betala skatt i en ideell förening', 'https://www.skatteverket.se/foreningar/deklarera/deklareraochbetalaskattienideellforeningelleretttrossamfund.4.1927c51b15e7ee438721ff8.html'],
  ['Så fyller du i Inkomstdeklaration 3', 'https://www.skatteverket.se/foreningar/deklarera/safyllerduiinkomstdeklaration3.4.1927c51b15e7ee43872276b.html'],
  ['Deklarera åt en ekonomisk förening', 'https://www.skatteverket.se/foreningar/deklarera/deklareraatenekonomiskforening.4.7eada0316ed67d7282c9fa.html'],
  ['När du inte behöver momsregistrera', 'https://www.skatteverket.se/foretag/moms/momsregistrering/ivissafallbehoverduinteregistreradittforetagformoms.4.3152d9ac158968eb8fd1efe.html'],
] as const;

type Momsdelad = Pick<Skatt['intakter'][number], 'foreMoms' | 'moms' | 'total'>;

const hjalprad = (namn: string, ideell: string, ekonomisk: string) =>
  html`<tr><th scope="row">${namn}</th><td>${ideell}</td><td>${ekonomisk}</td></tr>`;

export function skattesida(s: Sammanhang): Html {
  const { h, r } = s;
  const { avgifter, utlagg, kostnader, intakter, fastighetsavgift, forsaljning } = r.skatt;
  const oklara = [...kostnader, ...intakter].filter((k) => k.skattekoppling === 'oklart').map((k) => k.total);

  /** Three cells: before moms, moms and total. All link to the same posts. */
  const momsceller = (titel: string, rader: Momsdelad[]) => {
    const total = laggIhop(...rader.map((x) => x.total));
    const lankad = (belopp: Ore) =>
      total.rader.length ? html`<a href="#${h.id(titel, total.rader)}">${formateraKr(belopp)}</a>` : formateraKr(belopp);
    return [
      lankad(rader.reduce((t, x) => t + x.foreMoms, 0)),
      lankad(rader.reduce((t, x) => t + x.moms, 0)),
      lankad(total.belopp),
    ];
  };

  return html`
<h2>Skatt</h2>
<p>Siffror till den som deklarerar. Sidan är en vägledning och inte skatterådgivning. Hela beloppen räknas på den dag de betalades, och uppskattningar är inte med.</p>
${oklara.length > 0 && html`<p class="varning">Det finns poster med <a href="#${h.id('Oklar skattekoppling', laggIhop(...oklara).rader)}">oklar skattekoppling</a>. Bestäm dem före deklarationen.</p>`}
${naraMomsgransen(forsaljning) && html`<p class="varning">Försäljningen före moms är ${formateraKr(forsaljning)}. Gränsen för momsbefrielse är ${formateraKr(MOMSGRANS)} per år.</p>`}
<h3>Kostnader</h3>
${tabell(
  ['Skattekoppling och kategori', 'Före moms', 'Moms', 'Totalt'],
  kostnader.map((k) => {
    const namn = `${KOPPLING[k.skattekoppling]}: ${s.kategori(k.kategori)}`;
    return rad(namn, ...momsceller(`Kostnader, ${namn}`, [k]));
  }),
  rad('Totalt', ...momsceller('Kostnader under året', kostnader)),
)}
<h3>Intäkter från skog och annat</h3>
${tabell(
  ['Skattekoppling', 'Före moms', 'Moms', 'Totalt'],
  intakter.map((i) => rad(KOPPLING[i.skattekoppling], ...momsceller(`Intäkter, ${KOPPLING[i.skattekoppling]}`, [i]))),
  rad('Totalt', ...momsceller('Intäkter under året', intakter)),
)}
<h3>Avgifter från medlemmarna</h3>
${tabell(
  ['Slag', 'Belopp'],
  [
    rad(SLAG.medlemsavgift, h.summa('Medlemsavgifter under året', avgifter.medlemsavgift)),
    rad(SLAG.bruksavgift, h.summa('Bruksavgifter under året', avgifter.bruksavgift)),
    rad(SLAG.insats, h.summa('Insatser', avgifter.insats)),
    rad('Egna utlägg', h.summa('Egna utlägg', utlagg)),
  ],
)}
<h3>Fastighetsavgift och saldo</h3>
${tabell(
  ['Uppgift', 'Belopp'],
  [
    rad('Betald fastighetsavgift eller fastighetsskatt', h.summa('Fastighetsavgift', fastighetsavgift)),
    ...(r.kassa
      ? [
          rad('Ingående saldo', formateraKr(r.kassa.ingaende)),
          rad('Utgående saldo', html`<a href="#kassan">${formateraKr(r.kassa.utgaende)}</a>`),
        ]
      : []),
  ],
)}
<h3>Hjälp att hitta rätt ruta</h3>
<div class="tabell"><table>
<thead><tr><th scope="col">Uppgift</th><th scope="col">Ideell förening</th><th scope="col">Ekonomisk förening</th></tr></thead>
<tbody>
${hjalprad('Blankett', 'Inkomstdeklaration 3 med INK3R och INK3S [1][2]', 'Inkomstdeklaration 2 med INK2R och INK2S, varje år [3]')}
${hjalprad('Medlemsavgifter', 'Skattefria, INK3R 6.1 [2]', 'Skattefria när de täcker administration: INK2R 3.4, tas bort vid INK2S 4.5c [3]')}
${hjalprad('Kostnader som avgifterna täcker', 'Inte avdragsgilla [2]', 'Inte avdragsgilla, återläggs vid INK2S 4.3c [3]')}
${hjalprad('Insatser', 'Tas inte upp på de lästa sidorna', 'Skattefria, bundet eget kapital [3]')}
</tbody></table></div>
<p>För en ideell förening som inte är allmännyttig är inkomst av fastighet och näringsverksamhet skattepliktig med 20,6 %, och kostnader som hör till den inkomsten är avdragsgilla [1]. Räkenskapsår som slutar i september–december 2026 deklareras senast 2 augusti 2027 [1].</p>
<p>Företag med högst ${formateraKr(MOMSGRANS)} i omsättning per år kan vara befriade från moms och får då normalt inte dra av moms på inköp [4].</p>
<h3>Att bekräfta med Skatteverket</h3>
<ul>
<li>hur inkomst från avverkning redovisas</li>
<li>om bruksavgifter är skattepliktiga</li>
<li>om momsbefrielsen gäller den här föreningen</li>
<li>hur fastighetsavgiften redovisas</li>
</ul>
<h3>Källor, lästa 2026-12-29</h3>
<ol>${KALLOR.map(([namn, adress]) => html`<li><a href="${adress}" target="_blank" rel="noreferrer">${namn}</a></li>`)}</ol>`;
}
