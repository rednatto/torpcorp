<script lang="ts">
  import { formateraKr, formateraOre } from '../core/format.ts';
  import { momsAvviker } from '../core/kontroll.ts';
  import { onMount, tick } from 'svelte';
  import { kostnadsrubrik } from '../core/rubrik.ts';
  import type { Kostnad } from '../core/schema.ts';
  import { OVRIGT } from '../core/standardkategorier.ts';
  import { fyllFranSvar } from './ai.ts';
  import Aihjalp from './Aihjalp.svelte';
  import Dialog from './Dialog.svelte';
  import {
    bytDatum, forifyll, formularFranKostnad, formularFranKvitto, fyllFranUnderlag, kostnadsId, laggTillRad, OKAND,
    taBortRad, tolkaFormular, tomtFormular, type Falt,
  } from './formular.ts';
  import { gissaLeverantor, tolkaFilnamn } from './gissa.ts';
  import type { Innehall } from './hitta-belopp.ts';
  import type { Inkommen, NyttUnderlag } from './inslapp.ts';
  import { laggTillSumma, type Kassa } from './kassa.svelte.ts';
  import Knapprad from './Knapprad.svelte';
  import { pdfresurser, pdftext } from './pdf.ts';
  import { periodRunt } from './period.ts';
  import Radval from './Radval.svelte';
  import Underlagsvisare from './Underlagsvisare.svelte';

  let { kassa, post, inkommen, kvar, stang }: {
    kassa: Kassa;
    post: Kostnad | null;
    inkommen: Inkommen | null;
    /** How many more bills wait after this one. */
    kvar: number;
    stang: () => void;
  } = $props();

  // The dialog is created anew for each bill, so the props are only starting values.
  // svelte-ignore state_referenced_locally
  const { installningar } = kassa.data;
  const leverantorer = $derived(
    [...new Set(kassa.data.poster.flatMap((p) => (p.typ === 'kostnad' && p.leverantor ? p.leverantor : [])))].toSorted(),
  );
  // svelte-ignore state_referenced_locally
  const kvitto = inkommen?.kvitto ?? null;
  /** What the file name said, if anything. */
  let franFilnamn = $state(false);

  function borja() {
    if (post) return formularFranKostnad(post);
    if (kvitto) return formularFranKvitto(kvitto, kassa.data);
    const tomt = tomtFormular(kassa.idag);
    const fil = inkommen?.underlag[0];
    if (!fil) return tomt;
    const gissat = tolkaFilnamn(fil.namn);
    const leverantor = gissaLeverantor(fil.namn, leverantorer) ?? gissat.leverantor;
    franFilnamn = Boolean(leverantor || gissat.datum);
    if (gissat.datum) bytDatum(tomt, gissat.datum);
    return forifyll({ ...tomt, leverantor: leverantor ?? '' }, kassa.data.poster);
  }
  let f = $state(borja());
  // svelte-ignore state_referenced_locally
  let sparade = $state.raw(post?.underlag ?? []);
  // svelte-ignore state_referenced_locally
  let nya = $state.raw<NyttUnderlag[]>(inkommen?.underlag ?? []);

  const tolkning = $derived(tolkaFormular(f, { id: post?.id ?? kostnadsId(f, kassa.data.poster), underlag: sparade }));
  const dubbletter = $derived(nya.flatMap((n) => kassa.dubbletter(n.sha256, post?.id)));

  const flera = $derived(f.rader.length > 1);
  const medOvrigt = $derived([...installningar.kategorier, ...(installningar.kategorier.some((k) => k.id === OVRIGT.id) ? [] : [OVRIGT])]);

  function bytPeriod(steg = 0) {
    if (f.periodtyp === 'egen') return;
    Object.assign(f, periodRunt(f.periodtyp, (steg ? f.from : f.from || f.datum) || kassa.idag, steg));
  }

  function bytLeverantor() {
    if (!post) f = forifyll(f, kassa.data.poster);
  }

  async function laggTill(filer: FileList) {
    const lasta = await Promise.all(
      [...filer].map(async (fil) => laggTillSumma(fil.name, new Uint8Array(await fil.arrayBuffer()))),
    );
    const finns = new Set(underlag.map((u) => u.sha256));
    nya = [...nya, ...lasta.filter((n) => !finns.has(n.sha256))];
  }

  /** The bill being shown: the chosen one, or else the first. */
  let valt = $state.raw<string | null>(null);
  const underlag = $derived([...nya.map((n) => ({ ...n, fil: n.namn })), ...sparade.map((u) => ({ ...u, data: null }))]);
  const visat = $derived(underlag.find((u) => u.sha256 === valt) ?? underlag[0]);
  const visatInnehall = $derived(visat && (visat.data ? Promise.resolve(visat.data) : kassa.underlag(visat.fil)));

  /** The text of the bill being shown: null when it has none, undefined until that is known. */
  let underlagstext = $state.raw<string | null>();
  $effect(() => {
    const [fil, innehall] = [visat?.fil, visatInnehall];
    underlagstext = undefined;
    let aktuell = true;
    (async () => {
      const data = await innehall;
      const text = data && /\.pdf$/i.test(fil!) ? await pdftext(data, pdfresurser()).catch(() => null) : null;
      if (!aktuell) return;
      underlagstext = text;
      if (post || kvitto || !text || f.leverantor.trim()) return;
      f.leverantor = gissaLeverantor(text, leverantorer) ?? '';
      bytLeverantor();
    })();
    return () => (aktuell = false);
  });

  /** A receipt that lacks nothing only has to be accepted. */
  // svelte-ignore state_referenced_locally
  let granskar = $state(kvitto !== null && tolkaFormular(f, { id: 'x', underlag: [] }).kostnad !== null);
  const betalare = $derived(installningar.medlemmar.find((m) => m.id === f.betaldAv)?.namn);

  /** The field that the next click in the bill goes to. It stays chosen when the focus moves to the bill. */
  let aktivt = $state<Falt | null>(null);
  let formulardel = $state<HTMLElement>();

  onMount(() => {
    // Opening a saved cost must not make a stray click in the bill change it.
    if (post || kvitto) {
      formulardel?.focus();
      aktivt = null;
    } else fokusera(f.leverantor ? 'total' : 'leverantor');
  });

  function fokusera(falt: Falt | null) {
    aktivt = falt;
    if (falt) formulardel?.querySelector<HTMLInputElement>(`[data-falt="${falt}"]`)?.focus();
  }

  function hamta(plockat: Innehall): boolean {
    if (!aktivt) return false;
    const fore = f.leverantor;
    const nasta = fyllFranUnderlag(f, aktivt, plockat);
    if (nasta === undefined) return false;
    getSelection()?.removeAllRanges();
    if (f.leverantor !== fore) bytLeverantor();
    tick().then(() => fokusera(nasta));
    return true;
  }

  /** The last whole date, since a date field is empty while it is being typed. */
  // svelte-ignore state_referenced_locally
  let senasteDatum = f.datum;
  function skrivDatum(datum: string) {
    if (!datum || post) f.datum = datum;
    else {
      f.datum ||= senasteDatum;
      bytDatum(f, datum);
    }
    if (datum) senasteDatum = datum;
  }

  function taBort(summa: string) {
    nya = nya.filter((n) => n.sha256 !== summa);
    sparade = sparade.filter((u) => u.sha256 !== summa);
  }

  async function spara() {
    if (!tolkning.kostnad) throw new Error(tolkning.fel.join('\n'));
    await kassa.sparaPost(tolkning.kostnad, nya);
    stang();
  }
</script>

{#snippet beloppsfalt(etikett: string, falt: Falt, las: () => string, skriv: (v: string) => void)}
  <label>{etikett}
    <input class={['n', { aktivt: visat && aktivt === falt }]} data-falt={falt} onfocus={() => (aktivt = falt)} inputmode="decimal" bind:value={las, skriv} />
  </label>
{/snippet}

{#snippet kategorival(i: number)}
  <label>Kategori
    <select bind:value={f.rader[i]!.kategori}>
      {#each medOvrigt as k (k.id)}<option value={k.id}>{k.namn}</option>{/each}
    </select>
  </label>
{/snippet}

{#snippet radsumma(b: { belopp: number; moms: number } | null | undefined)}
  {#if b}<p class="svag">{formateraKr(b.belopp - b.moms)} + moms {formateraKr(b.moms)} = {formateraKr(b.belopp)}</p>{/if}
{/snippet}

{#snippet momsvarning(b: { belopp: number; moms: number } | null | undefined)}
  {#if b && momsAvviker(b)}<p class="varning">Momsen motsvarar inte 0, 6, 12 eller 25 %. Kontrollera beloppen. Det går att spara ändå.</p>{/if}
{/snippet}

<Dialog rubrik={post ? 'Ändra kostnad' : kvitto ? 'Kvitto' : 'Ny kostnad'} bred={underlag.length > 0} {stang}>
  {#if kvar}<p class="svag">{kvar} underlag till väntar efter det här.</p>{/if}
  {#if inkommen?.saknade.length}<p class="varning">Kvittots bilaga följde inte med: {inkommen.saknade.join(', ')}</p>{/if}
  {#each dubbletter as d (d.id)}
    <p class="varning">Samma fil finns redan på {kostnadsrubrik(d)}, {d.datum}, {formateraKr(d.total)}.</p>
  {/each}

  <div class={{ delad: underlag.length > 0 }}>
  {#if visat}
    <section class="underlag" aria-label="Underlag">
      {#key visat.sha256}
        {#await visatInnehall then data}
          {#if data}<Underlagsvisare namn={visat.fil} {data} valj={granskar ? undefined : hamta} />{:else}<p class="varning">{visat.fil} saknas i mappen.</p>{/if}
        {/await}
      {/key}
    </section>
  {/if}

  {#if granskar}
    <div class="stapel">
      <dl>
        <dt>Gäller</dt><dd class="text">{f.notering || '–'}</dd>
        <dt>Belopp</dt><dd><strong>{f.total} kr</strong></dd>
        <dt>Datum</dt><dd>{f.datum}</dd>
        <dt>Betalt av</dt><dd>{betalare}</dd>
        <dt>Inköpsställe</dt><dd>{f.leverantor || '–'}</dd>
        <dt>Kategori</dt><dd>{medOvrigt.find((k) => k.id === f.rader[0]!.kategori)?.namn}</dd>
      </dl>
      <p class="svag">Utlägget räknas av från det {betalare} ska betala in. Själva kostnaden {f.rader[0]!.fallerPa === 'alla' ? 'delas av alla' : 'faller på vissa familjer'}, som om kassan hade betalat.</p>
      <Knapprad {kassa} post={null} {spara} {stang} sparbar={tolkning.kostnad !== null} etikett="Godkänn och spara">
        <button onclick={() => (granskar = false)}>Ändra</button>
      </Knapprad>
    </div>
  {:else}
  <div class="stapel" bind:this={formulardel} tabindex="-1">
    {#if franFilnamn}<p class="svag">Leverantör och datum är hämtade från filnamnet när de står där. Kontrollera dem.</p>{/if}
    <div class="rad">
      <label class="vaxer">Leverantör
        <input class={{ aktivt: visat && aktivt === 'leverantor' }} data-falt="leverantor" onfocus={() => (aktivt = 'leverantor')} list="leverantorer" bind:value={f.leverantor} onchange={bytLeverantor} />
      </label>
      <datalist id="leverantorer">{#each leverantorer as l (l)}<option value={l}></option>{/each}</datalist>
      <label class="vaxer">Vad gäller det? (frivilligt) <input bind:value={f.notering} /></label>
    </div>
    <div class="rad">
      {@render beloppsfalt('Total med moms, kr', 'total', () => f.total, (v) => (f.total = v))}
      {#if !flera}
        {@render beloppsfalt('Varav moms, kr', 'momssumma', () => f.momssumma, (v) => (f.momssumma = v))}
        {@render kategorival(0)}
      {/if}
    </div>
    <div class="rad">
      <label>Betald <input type="date" class={{ aktivt: visat && aktivt === 'datum' }} data-falt="datum" onfocus={() => (aktivt = 'datum')} bind:value={() => f.datum, skrivDatum} /></label>
      <label>Betald av
        <select bind:value={f.betaldAv}>
          {#if f.betaldAv === OKAND}<option value={OKAND} disabled>Välj, kvittot säger {kvitto?.betaldAv}</option>{/if}
          <option value="">Kassan</option>
          {#each installningar.medlemmar as m (m.id)}<option value={m.id}>{m.namn} (eget utlägg)</option>{/each}
        </select>
      </label>
    </div>
    <div class="rad">
      <label>Avser
        <select bind:value={f.periodtyp} onchange={() => bytPeriod()}>
          <option value="manad">Månad</option><option value="kvartal">Kvartal</option><option value="ar">År</option><option value="egen">Egna datum</option>
        </select>
      </label>
      {#if f.periodtyp === 'egen'}
        <label>Från <input type="date" class={{ aktivt: visat && aktivt === 'from' }} data-falt="from" onfocus={() => (aktivt = 'from')} bind:value={f.from} /></label>
        <label>Till och med <input type="date" class={{ aktivt: visat && aktivt === 'tom' }} data-falt="tom" onfocus={() => (aktivt = 'tom')} bind:value={f.tom} /></label>
      {:else}
        <button aria-label="Föregående period" onclick={() => bytPeriod(-1)}>‹</button>
        <span class="period">{f.from} – {f.tom}</span>
        <button aria-label="Nästa period" onclick={() => bytPeriod(1)}>›</button>
      {/if}
    </div>

    {#if flera}
      <fieldset class="rader">
        <legend>Rader</legend>
        <div class="rad">
          {#if f.momslage === 'summa'}{@render beloppsfalt('Moms för alla rader, kr', 'momssumma', () => f.momssumma, (v) => (f.momssumma = v))}{/if}
          <details class="kugge">
            <summary aria-label="Hur moms anges" title="Hur moms anges">⚙</summary>
            <div class="stapel">
              <label class="ruta"><input type="checkbox" bind:checked={f.inklMoms} /> Radernas belopp är med moms</label>
              <label class="ruta"><input type="checkbox" bind:checked={() => f.momslage === 'rad', (v) => (f.momslage = v ? 'rad' : 'summa')} /> Ange moms för varje rad</label>
            </div>
          </details>
        </div>
        {#each f.rader as rad, i (i)}
          <div class="kostnadsrad" role="group" aria-label="Rad {i + 1}">
            <div class="rad">
              {@render beloppsfalt(f.inklMoms ? 'Belopp med moms' : 'Belopp före moms', `${i}.belopp`, () => rad.belopp, (v) => (rad.belopp = v))}
              {#if f.momslage === 'rad'}{@render beloppsfalt('Moms', `${i}.moms`, () => rad.moms, (v) => (rad.moms = v))}{/if}
              {@render kategorival(i)}
              <button aria-label="Ta bort rad {i + 1}" onclick={() => taBortRad(f, i)}>Ta bort</button>
            </div>
            <Radval bind:rad={f.rader[i]!} familjer={installningar.familjer} />
            {@render radsumma(tolkning.belopp[i])}
            {@render momsvarning(tolkning.belopp[i])}
          </div>
        {/each}
        <button onclick={() => laggTillRad(f, installningar)}>Lägg till rad</button>
        <p class={["differens", { klar: tolkning.differens === 0 }]} aria-live="polite">
          Skillnad mot totalen: <strong>{tolkning.differens === null ? '–' : `${formateraOre(tolkning.differens, { alltidOre: true })} kr`}</strong>
        </p>
      </fieldset>
    {:else}
      {@render momsvarning(tolkning.belopp[0])}
      <Radval bind:rad={f.rader[0]!} familjer={installningar.familjer} />
      <div><button onclick={() => laggTillRad(f, installningar)}>Dela upp på flera rader</button></div>
    {/if}

    <label class="ruta"><input type="checkbox" bind:checked={f.uppskattad} /> Uppskattad kostnad, inte betald</label>

    {#if visat && !post && underlagstext !== undefined}
      {#await visatInnehall then data}
        <Aihjalp
          text={underlagstext}
          bild={data && !/\.pdf$/i.test(visat.fil) ? { namn: visat.fil, data } : null}
          kategorier={installningar.kategorier}
          fyll={(svar) => (f = fyllFranSvar(f, svar, kassa.data))}
        />
      {/await}
    {/if}

    <div>
      <ul class="filer">
        {#each underlag as u (u.sha256)}
          <li>
            <button class="lank" aria-pressed={u.sha256 === visat?.sha256} onclick={() => (valt = u.sha256)}>{u.fil}</button>
            <button aria-label="Ta bort {u.fil}" onclick={() => taBort(u.sha256)}>Ta bort</button>
          </li>
        {/each}
      </ul>
      <label>Lägg till underlag
        <input type="file" multiple accept=".pdf,image/*,.heic,.heif" onchange={async (e) => { const falt = e.currentTarget; await laggTill(falt.files!); falt.value = ''; }} />
      </label>
    </div>

    {#if !tolkning.kostnad}
      <ul class="svag" aria-label="Kvar att fylla i">{#each tolkning.fel as rad (rad)}<li>{rad}</li>{/each}</ul>
    {/if}
    <Knapprad {kassa} {post} {spara} {stang} sparbar={tolkning.kostnad !== null} />
  </div>
  {/if}
  </div>
</Dialog>

<style>
  .delad { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.5rem; flex: 1; min-height: 0; }
  /* The bill and the form scroll separately, so the bill stays put when the next field gets focus. */
  .delad > * { overflow-y: auto; scrollbar-gutter: stable; align-content: start; padding: .25rem; }
  @media (max-width: 60rem) { .delad { grid-template-columns: minmax(0, 1fr); grid-template-rows: 45vh auto; } }
  input.aktivt { background: var(--markering); outline: 2px solid var(--accent); }
  [tabindex='-1']:focus { outline: none; }
  .vaxer { flex: 1 1 14rem; }
  .period { align-self: center; padding-top: 1.4rem; white-space: nowrap; }
  .rader { position: relative; }
  .kugge { position: absolute; top: -.25rem; right: .75rem; z-index: 1; }
  .kugge summary { font-size: 1.3rem; line-height: 1; list-style: none; padding: .3rem; background: var(--bg); }
  .kugge summary::-webkit-details-marker { display: none; }
  .kugge > div { position: absolute; top: 100%; right: 0; width: max-content; max-width: 80vw; padding: .75rem; background: var(--yta); border: 1px solid var(--linje); border-radius: .5rem; box-shadow: 0 4px 12px rgb(0 0 0 / .15); }
  .kostnadsrad { border-top: 1px solid var(--linje); margin-top: .75rem; padding: .75rem 0; }
  .kostnadsrad .rad { margin-bottom: .5rem; }
  .differens strong { color: var(--varning); font-variant-numeric: tabular-nums; }
  .differens.klar strong { color: var(--accent); }
  ul { padding-left: 1.2rem; margin: .25rem 0; }
  .filer { list-style: none; padding: 0; display: grid; gap: .4rem; }
  .text { white-space: pre-line; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: .5rem 1.25rem; margin: 0; font-size: 1.05rem; }
  dt { color: var(--svag); }
  dd { margin: 0; }
</style>
