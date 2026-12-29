import type { Tackning } from '../core/balans.ts';
import { sortera, type Familjerad, type Resultat } from '../core/berakna.ts';
import { formateraKr, formateraProcent } from '../core/format.ts';
import type { Betalningslage } from '../core/inbetalningar.ts';
import type { Data, Kostnad, Post } from '../core/schema.ts';
import { laggIhop, type Summa } from '../core/summa.ts';
import { minus, type Harledning, type Rad } from './harledningar.ts';
import { html, Html } from './html.ts';
import { KOPPLING, manadsnamn, rad, Sammanhang, tabell } from './sammanhang.ts';
import { skattesida } from './skattesida.ts';
import { STIL } from './stil.ts';

const uppskattadMarke = html`<span class="marke">uppskattad</span>`;

const tackningstext = ({ kvot, marginal }: Tackning) =>
  kvot === null
    ? 'Det finns inga löpande kostnader att jämföra med.'
    : marginal >= 0
      ? `Avgifterna täcker de löpande kostnader som faller på alla, med ${formateraKr(marginal)} i marginal per år.`
      : `Avgifterna är ${formateraKr(-marginal)} per år för låga för att täcka de löpande kostnader som faller på alla.`;

const planrad = (text: string, belopp: number): Rad[] => (belopp ? [{ text, belopp, lank: 'plan' }] : []);

/** Yearly contributions as one line per family, pointing at the plan. */
const planrader = (s: Sammanhang, belopp: (f: Familjerad) => number): Rad[] =>
  s.r.familjer.flatMap((f) => planrad(`Plan för ${s.familj(f.familj)}`, belopp(f)));

const familjeplan = (f: Familjerad): Rad[] => [
  ...planrad('Månadsbelopp', f.plan.avgifter),
  ...planrad('Bruksavgift', f.plan.bruksavgift),
];

function andelsrader(s: Sammanhang, f: Familjerad): Rad[] {
  if (!f.andelAlla) return [];
  const { familjer } = s.data.installningar;
  const andel = familjer.find((x) => x.id === f.familj)!.andel;
  const { alla } = s.r.lopande;
  return [
    {
      text: `${andel} av ${familjer.reduce((sum, x) => sum + x.andel, 0)} andelar av ${formateraKr(alla.belopp)}`,
      belopp: f.andelAlla,
      lank: s.h.id('Löpande kostnader som faller på alla', alla.rader),
    },
  ];
}

const kostnadsandelsrader = (s: Sammanhang, f: Familjerad): Rad[] => [...andelsrader(s, f), ...f.bruk.rader];

function saldolank(s: Sammanhang): Html {
  const k = s.r.kassa!;
  return s.h.belopp('Kassans utgående saldo', [
    { text: 'Ingående saldo', belopp: k.ingaende },
    ...k.inbetalningar.rader,
    ...k.intakter.rader,
    ...minus(k.kostnader),
  ]);
}

function kvar(s: Sammanhang, l: Betalningslage, vem: string): Html {
  const tidigare = l.ingaende > 0 ? 'Kvar från tidigare år' : 'Tillgodo från tidigare år';
  const lank = s.h.belopp(`Kvar att betala, ${vem}`, [
    ...(l.ingaende ? [{ text: tidigare, belopp: l.ingaende }] : []),
    ...planrad('Förväntat hittills i år', l.forvantatHittills),
    ...minus(l.inbetalt),
    ...minus(l.utlagg),
  ]);
  return l.kvar < 0 ? html`${lank} <span class="svag">tillgodo</span>` : lank;
}

/** Families that have, or have had, anything to do with a bruksavgift. */
const medBruk = (r: Resultat) =>
  r.inbetalningar.familjer.filter((f) => f.forvantatHelar || f.ingaende || f.inbetalt.rader.length);

function oversikt(s: Sammanhang): Html {
  const { r, h } = s;
  const { lopande, tackning, kassa } = r;
  return html`
<h2>Översikt</h2>
${r.varningar.map((v) => html`<p class="varning">${v.text}${v.post && html` <a href="#post-${v.post}">${s.rubrik(s.post(v.post))}</a>`}</p>`)}
<ul class="tal">
<li>Löpande kostnader per år<strong>${h.summa('Löpande kostnader', lopande.total)}</strong><span class="svag">${formateraKr(Math.round(lopande.total.belopp / 12))} per månad i snitt</span></li>
<li>Täckning av det som faller på alla<strong>${formateraProcent(tackning.kvot)}</strong><span class="svag">${h.belopp('Medlemsavgifter enligt plan', planrader(s, (f) => f.plan.avgifter))} mot ${h.summa('Löpande kostnader som faller på alla', lopande.alla)}</span></li>
${kassa && html`<li>Kassans saldo ${r.ar}<strong>${saldolank(s)}</strong><span class="svag">${r.buffertManader !== null && `räcker till ${r.buffertManader.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} månaders löpande kostnader`}</span></li>`}
</ul>
<p>${tackningstext(tackning)}</p>
${lopande.uppskattat.belopp !== 0 && html`<p>${uppskattadMarke} Av de löpande kostnaderna är ${h.summa('Uppskattade löpande kostnader', lopande.uppskattat)} uppskattningar. De påverkar varken kassan eller skattesidan.</p>`}
<h3>Balans mellan familjerna</h3>
${tabell(
  ['Familj', 'Kostnadsandel', 'Plan', 'Plan ÷ andel'],
  r.familjer.map((f) => {
    const namn = s.familj(f.familj);
    return rad(
      namn,
      h.belopp(`Kostnadsandel för ${namn}`, kostnadsandelsrader(s, f)),
      h.belopp(`Plan för ${namn}`, familjeplan(f)),
      formateraProcent(f.kvot),
    );
  }),
)}
<p class="svag">Balansen är underlag för samtal och skapar inga skulder mellan familjerna. <a href="#familjer">Mer om familjerna</a></p>
<h3>Kvar att betala till och med ${manadsnamn(r.tillManad)}</h3>
${tabell(
  ['Vem', 'Kvar'],
  [
    ...r.inbetalningar.medlemmar.map((m) => rad(s.medlem(m.medlem), kvar(s, m, s.medlem(m.medlem)))),
    ...medBruk(r).map((f) => rad(`Bruksavgift ${s.familj(f.familj)}`, kvar(s, f, `Bruksavgift ${s.familj(f.familj)}`))),
  ],
)}
<p class="svag">Egna utlägg är avräknade. <a href="#inbetalningar">Så är det räknat</a></p>`;
}

function familjer(s: Sammanhang): Html {
  const { r, h } = s;
  const namn = (f: Familjerad) => s.familj(f.familj);
  const helaPlanen = () => h.belopp('Hela planen', planrader(s, (f) => f.plan.total));
  return html`
<h2>Familjer</h2>
<p>Kostnadsandelen är familjens andel av det som faller på alla plus dess del av brukskostnaderna. Planen är medlemmarnas månadsbelopp plus familjens bruksavgift.</p>
${tabell(
  ['Familj', 'Andel av alla', 'Bruk', 'Kostnadsandel', 'Plan', 'Plan ÷ andel'],
  r.familjer.map((f) =>
    rad(
      namn(f),
      h.belopp(`Andel av alla, ${namn(f)}`, andelsrader(s, f)),
      h.summa(`Brukskostnader, ${namn(f)}`, f.bruk),
      h.belopp(`Kostnadsandel för ${namn(f)}`, kostnadsandelsrader(s, f)),
      h.belopp(`Plan för ${namn(f)}`, familjeplan(f)),
      formateraProcent(f.kvot),
    ),
  ),
  rad(
    'Totalt',
    h.summa('Löpande kostnader som faller på alla', r.lopande.alla),
    h.summa('Brukskostnader', r.lopande.brukare),
    h.summa('Löpande kostnader', r.lopande.total),
    helaPlanen(),
    formateraProcent(r.familjerTotalt.kvot),
  ),
)}
<h3>Faktiskt betalt under ${r.ar}</h3>
<p class="svag">Medlemsavgifter, bruksavgifter och egna utlägg. Insatser räknas inte här.</p>
${tabell(
  ['Familj', 'Betalt', 'Plan för året'],
  r.familjer.map((f) => rad(namn(f), h.summa(`Betalt av ${namn(f)}`, f.betalt), h.belopp(`Plan för ${namn(f)}`, familjeplan(f)))),
  rad('Totalt', h.summa('Betalt av familjerna', laggIhop(...r.familjer.map((f) => f.betalt))), helaPlanen()),
)}
<h3>Engångskostnader</h3>
<p class="svag">Reparationer och investeringar. De påverkar kassan men inte täckningen.</p>
${tabell(
  ['Familj', 'Del av engångskostnader'],
  r.familjer.map((f) =>
    rad(
      namn(f),
      h.belopp(
        `Engångskostnader, ${namn(f)}`,
        f.engang ? [{ text: `Del för ${namn(f)}`, belopp: f.engang, lank: h.id('Engångskostnader', r.engang.rader) }] : [],
      ),
    ),
  ),
  rad('Totalt', h.summa('Engångskostnader', r.engang)),
)}`;
}

/** The total row of a payment table: every column added up. */
function laggIhopLagen(rader: Betalningslage[]): Betalningslage {
  const summa = (valj: (l: Betalningslage) => number) => rader.reduce((t, l) => t + valj(l), 0);
  const poster = (valj: (l: Betalningslage) => Summa) => laggIhop(...rader.map(valj));
  return {
    manadsbelopp: summa((l) => l.manadsbelopp),
    ingaende: summa((l) => l.ingaende),
    forvantatHittills: summa((l) => l.forvantatHittills),
    forvantatHelar: summa((l) => l.forvantatHelar),
    inbetalt: poster((l) => l.inbetalt),
    utlagg: poster((l) => l.utlagg),
    kvar: summa((l) => l.kvar),
  };
}

function inbetalningar(s: Sammanhang): Html {
  const { r, h } = s;
  const { medlemmar, planStart } = r.inbetalningar;
  const bruk = medBruk(r);
  const { plan, bruksavgifter } = s.data.installningar;

  const betalrad = (namn: string, l: Betalningslage, vem = namn) =>
    rad(
      namn,
      kvar(s, l, vem),
      h.belopp(`Från tidigare år, ${vem}`, l.ingaende ? [{ text: `Saldo vid utgången av ${r.ar - 1}`, belopp: l.ingaende }] : []),
      h.belopp(`Förväntat hittills, ${vem}`, planrad('Förväntat enligt plan', l.forvantatHittills)),
      h.summa(`Inbetalt, ${vem}`, l.inbetalt),
      h.summa(`Egna utlägg, ${vem}`, l.utlagg),
      h.belopp(`Förväntat hela året, ${vem}`, planrad('Förväntat enligt plan', l.forvantatHelar)),
    );
  const betaltabell = (rader: [string, Betalningslage][], alla: string) =>
    tabell(
      ['Vem', 'Kvar', 'Från tidigare år', `Förväntat till ${manadsnamn(r.tillManad)}`, 'Inbetalt', 'Egna utlägg', 'Förväntat hela året'],
      rader.map(([namn, l]) => betalrad(namn, l)),
      betalrad('Totalt', laggIhopLagen(rader.map(([, l]) => l)), alla),
    );

  return html`
<h2>Inbetalningar</h2>
<p>Kvar att betala = från tidigare år + förväntat hittills − inbetalt − egna utlägg.${planStart && ` Räkningen börjar ${manadsnamn(planStart)}.`} Ett minusbelopp är tillgodo och följer med framåt.</p>
<h3>Månadsbelopp per medlem</h3>
${betaltabell(medlemmar.map((m) => [s.medlem(m.medlem), m]), 'alla medlemmar')}
${bruk.length > 0 && html`<h3>Bruksavgift per familj</h3>
${betaltabell(bruk.map((f) => [`Bruksavgift ${s.familj(f.familj)}`, f]), 'alla bruksavgifter')}`}
${r.skatt.avgifter.insats.rader.length > 0 && html`<h3>Insatser</h3><p>Under året har ${h.summa('Insatser', r.skatt.avgifter.insats)} betalats in som insats. Insatser räknas inte av mot månadsbeloppen.</p>`}
<h3 id="plan">Planen</h3>
${tabell(
  ['Vem', 'Från och med', 'Per månad'],
  [
    ...plan.map((p) => rad(s.medlem(p.medlem), manadsnamn(p.from), formateraKr(p.manadsbelopp))),
    ...bruksavgifter.map((b) => rad(`Bruksavgift ${s.familj(b.familj)}`, manadsnamn(b.from), formateraKr(b.manadsbelopp))),
  ],
)}`;
}

const postlank = (s: Sammanhang, post: Post): Html =>
  html`<a href="#post-${post.id}">${s.rubrik(post)}</a>${post.typ === 'kostnad' && post.uppskattad && html` ${uppskattadMarke}`}`;

function kostnader(s: Sammanhang): Html {
  const { r, h } = s;
  const berorda = laggIhop(r.lopande.total, r.engang).rader.map((x) => s.post(x.post) as Kostnad);
  return html`
<h2>Kostnader</h2>
<p>Kostnaderna är utspridda per dag över den period de gäller. Det som betalades under året finns på sidan <a href="#kassan">Kassan</a>.</p>
<h3>Per kategori</h3>
${tabell(
  ['Kategori', 'Löpande', 'Engång'],
  r.kategorier.map((k) => {
    const namn = s.kategori(k.kategori);
    return rad(namn, h.summa(`Löpande kostnader, ${namn}`, k.lopande), h.summa(`Engångskostnader, ${namn}`, k.engang));
  }),
  rad('Totalt', h.summa('Löpande kostnader', r.lopande.total), h.summa('Engångskostnader', r.engang)),
)}
<h3>Löpande kostnader per månad</h3>
${tabell(
  ['Månad', 'Faller på alla', 'Bruk', 'Totalt'],
  r.lopande.manader.map((m) => rad(manadsnamn(m.manad), formateraKr(m.alla), formateraKr(m.brukare), formateraKr(m.total))),
  rad(
    'Hela året',
    h.summa('Löpande kostnader som faller på alla', r.lopande.alla),
    h.summa('Brukskostnader', r.lopande.brukare),
    h.summa('Löpande kostnader', r.lopande.total),
  ),
)}
<h3>Bruksavgifter mot brukskostnader</h3>
<p>Bruksavgifterna enligt plan är ${h.belopp('Bruksavgifter enligt plan', planrader(s, (f) => f.plan.bruksavgift))} och brukskostnaderna ${h.summa('Brukskostnader', r.lopande.brukare)}. Skillnaden är ${formateraKr(r.bruk.marginal)}.</p>
<h3>Alla kostnader som berör ${r.ar}</h3>
${tabell(
  ['Kostnad', 'Period', 'Hela beloppet'],
  berorda.map((k) => rad(postlank(s, k), `${k.period.from} – ${k.period.tom}`, formateraKr(k.total))),
)}`;
}

function kassan(s: Sammanhang): Html {
  const { r, h } = s;
  const k = r.kassa;
  if (!k) {
    return html`<h2>Kassan</h2><p>Kassan har inget saldo för ${r.ar}. Ingående saldo gäller från ${s.data.installningar.ingaendeSaldo.datum}.</p>`;
  }
  return html`
<h2>Kassan</h2>
<p>Här räknas hela beloppet på den dag det betalades. Egna utlägg rör inte kassan, och uppskattningar räknas inte.</p>
${tabell(
  [`Under ${r.ar}`, 'Belopp'],
  [
    rad('Ingående saldo', formateraKr(k.ingaende)),
    rad('Inbetalningar', h.summa('Inbetalningar till kassan', k.inbetalningar)),
    rad('Intäkter', h.summa('Intäkter till kassan', k.intakter)),
    rad('Kostnader betalda av kassan', h.belopp('Kostnader betalda av kassan', minus(k.kostnader))),
  ],
  rad('Utgående saldo', saldolank(s)),
)}
<p>Egna utlägg under året, som inte rör kassan: ${h.summa('Egna utlägg', r.skatt.utlagg)}.</p>`;
}

function harledning(s: Sammanhang, { id, titel, rader, belopp }: Harledning): Html {
  return html`
<section class="sida detalj" id="${id}">
<h2>${titel}</h2>
${tabell(
  ['Post', 'Datum', 'Belopp'],
  rader.map((x) => {
    if ('post' in x) return rad(postlank(s, s.post(x.post)), s.post(x.post).datum, formateraKr(x.belopp));
    return rad(x.lank ? html`<a href="#${x.lank}">${x.text}</a>` : x.text, '', formateraKr(x.belopp));
  }),
  rad('Summa', '', formateraKr(belopp)),
)}
</section>`;
}

function postdetalj(s: Sammanhang, post: Post, underlagslankar: boolean): Html {
  const falt: [string, Html | string][] = [['Datum', post.datum]];
  if (post.typ === 'inbetalning') falt.push(['Belopp', formateraKr(post.belopp)]);
  if (post.typ === 'intakt') {
    falt.push(
      ['Belopp', `${formateraKr(post.belopp)}, varav moms ${formateraKr(post.moms)}`],
      ['Skattekoppling', KOPPLING[post.skattekoppling]],
    );
  }
  if (post.typ === 'kostnad') {
    falt.push(
      ['Total', formateraKr(post.total)],
      ['Period', `${post.period.from} – ${post.period.tom}`],
      ['Betald av', post.betaldAv === 'kassan' ? 'Kassan' : `${s.medlem(post.betaldAv.medlem)} (eget utlägg)`],
    );
    if (post.notering) falt.push(['Notering', post.notering]);
    for (const { fil } of post.underlag) {
      falt.push(['Underlag', underlagslankar ? html`<a href="../underlag/${encodeURIComponent(fil)}">${fil}</a>` : fil]);
    }
  }
  return html`
<section class="sida detalj" id="post-${post.id}">
<h2>${s.rubrik(post)}${post.typ === 'kostnad' && post.uppskattad && html` ${uppskattadMarke}`}</h2>
<dl>${falt.map(([namn, varde]) => html`<dt>${namn}</dt><dd>${varde}</dd>`)}</dl>
${post.typ === 'kostnad' && tabell(
  ['Del', 'Före moms', 'Moms', 'Belopp'],
  post.delar.map((d) =>
    rad(
      html`${s.kategori(d.kategori)}<br><span class="svag">${d.lopande ? 'Löpande' : 'Engång'}, ${d.fallerPa === 'alla' ? 'alla' : d.fallerPa.brukare.map(s.familj).join(' och ')}, ${KOPPLING[d.skattekoppling].toLowerCase()}</span>`,
      formateraKr(d.belopp - d.moms),
      formateraKr(d.moms),
      formateraKr(d.belopp),
    ),
  ),
)}
</section>`;
}

/** One self-contained page. Links to bills are relative to `resultat/` in the data folder. */
export function rapport(osorterad: Data, r: Resultat, { underlagslankar }: { underlagslankar: boolean }): string {
  const data = sortera(osorterad);
  const s = new Sammanhang(data, r);
  const sidor = [
    ['oversikt', 'Översikt', oversikt(s)],
    ['familjer', 'Familjer', familjer(s)],
    ['inbetalningar', 'Inbetalningar', inbetalningar(s)],
    ['kostnader', 'Kostnader', kostnader(s)],
    ['kassan', 'Kassan', kassan(s)],
    ['skatt', 'Skatt', skattesida(s)],
  ] as const;
  const namnda = new Set([
    ...s.h.alla.flatMap((h) => h.rader.flatMap((x) => ('post' in x ? [x.post] : []))),
    ...r.varningar.flatMap((v) => v.post ?? []),
  ]);
  return html`<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Torpkassan ${r.ar}</title>
<style>${new Html(STIL)}</style>
</head>
<body>
<header><h1>Torpkassan ${r.ar}</h1><p class="svag">Räknat till och med ${manadsnamn(r.tillManad)}</p></header>
<nav aria-label="Sidor"><ul>${sidor.map(([id, namn]) => html`<li><a href="#${id}">${namn}</a></li>`)}</ul></nav>
<main>
${sidor.map(([id, , innehall]) => html`<section class="sida" id="${id}">${innehall}</section>\n`)}
${s.h.alla.map((h) => harledning(s, h))}
${data.poster.filter((p) => namnda.has(p.id)).map((p) => postdetalj(s, p, underlagslankar))}
</main>
</body>
</html>
`.text;
}
