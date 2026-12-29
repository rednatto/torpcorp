<script lang="ts">
  import { formateraKr, formateraOre } from '../core/format.ts';
  import { momsAvviker } from '../core/kontroll.ts';
  import { tick } from 'svelte';
  import type { Kostnad, Ore } from '../core/schema.ts';
  import { KOPPLING } from '../rapport/sammanhang.ts';
  import Dialog from './Dialog.svelte';
  import {
    forifyll, formularFranKostnad, formularFranKvitto, fyllFalt, kostnadsId, nyRad, OKAND, tolkaFormular, tomtFormular,
    type Falt,
  } from './formular.ts';
  import type { Inkommen, NyttUnderlag } from './inslapp.ts';
  import { laggTillSumma, type Kassa } from './kassa.svelte.ts';
  import Knapprad from './Knapprad.svelte';
  import { periodRunt } from './period.ts';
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
  // svelte-ignore state_referenced_locally
  let f = $state(
    post
      ? formularFranKostnad(post)
      : inkommen?.kvitto
        ? formularFranKvitto(inkommen.kvitto, kassa.data)
        : tomtFormular(installningar, kassa.idag),
  );
  // svelte-ignore state_referenced_locally
  let sparade = $state.raw(post?.underlag ?? []);
  // svelte-ignore state_referenced_locally
  let nya = $state.raw<NyttUnderlag[]>(inkommen?.underlag ?? []);

  const tolkning = $derived(tolkaFormular(f, { id: post?.id ?? kostnadsId(f, kassa.data.poster), underlag: sparade }));
  const dubbletter = $derived(nya.flatMap((n) => kassa.dubbletter(n.sha256, post?.id)));
  const leverantorer = $derived([...new Set(kassa.data.poster.flatMap((p) => (p.typ === 'kostnad' ? p.leverantor : [])))].toSorted());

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

  /** The field that the next clicked amount goes to. It stays chosen when the focus moves to the bill. */
  // svelte-ignore state_referenced_locally
  let aktivt = $state<Falt | null>(post || inkommen?.kvitto ? null : 'total');
  let formulardel: HTMLElement;

  async function hamta(ore: Ore) {
    if (!aktivt) return;
    getSelection()?.removeAllRanges();
    aktivt = fyllFalt(f, aktivt, ore);
    await tick();
    if (aktivt) formulardel.querySelector<HTMLInputElement>(`[data-falt="${aktivt}"]`)?.focus();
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

{#snippet radsumma(b: { belopp: number; moms: number } | null | undefined)}
  {#if b}
    <p class="svag">{formateraKr(b.belopp - b.moms)} + moms {formateraKr(b.moms)} = {formateraKr(b.belopp)}</p>
    {#if momsAvviker(b)}<p class="varning">Momsen motsvarar inte 0, 6, 12 eller 25 %. Kontrollera beloppen. Det går att spara ändå.</p>{/if}
  {/if}
{/snippet}

<Dialog rubrik={post ? 'Ändra kostnad' : 'Ny kostnad'} bred {stang}>
  {#if kvar}<p class="svag">{kvar} underlag till väntar efter det här.</p>{/if}
  {#if inkommen?.saknade.length}<p class="varning">Kvittots bilaga följde inte med: {inkommen.saknade.join(', ')}</p>{/if}
  {#each dubbletter as d (d.id)}
    <p class="varning">Samma fil finns redan på {d.leverantor}, {d.datum}, {formateraKr(d.total)}.</p>
  {/each}

  <div class={{ delad: underlag.length > 0 }}>
  {#if visat}
    <section class="underlag" aria-label="Underlag">
      {#key visat.sha256}
        {#await visatInnehall then data}
          {#if data}<Underlagsvisare namn={visat.fil} {data} valj={hamta} />{:else}<p class="varning">{visat.fil} saknas i mappen.</p>{/if}
        {/await}
      {/key}
    </section>
  {/if}
  <div class="stapel" bind:this={formulardel}>
    <div class="rad">
      <label class="vaxer">Leverantör <input list="leverantorer" bind:value={f.leverantor} onchange={bytLeverantor} /></label>
      <datalist id="leverantorer">{#each leverantorer as l (l)}<option value={l}></option>{/each}</datalist>
      <label>Betald <input type="date" bind:value={f.datum} /></label>
      <label>Total med moms, kr <input class={["n", { aktivt: aktivt === 'total' }]} data-falt="total" onfocus={() => (aktivt = 'total')} inputmode="decimal" bind:value={f.total} /></label>
    </div>

    <div class="rad">
      <label>Period
        <select bind:value={f.periodtyp} onchange={() => bytPeriod()}>
          <option value="manad">Månad</option><option value="kvartal">Kvartal</option><option value="ar">År</option><option value="egen">Egna datum</option>
        </select>
      </label>
      {#if f.periodtyp !== 'egen'}<button aria-label="Föregående period" onclick={() => bytPeriod(-1)}>‹</button>{/if}
      <label>Från <input type="date" bind:value={f.from} disabled={f.periodtyp !== 'egen'} /></label>
      <label>Till och med <input type="date" bind:value={f.tom} disabled={f.periodtyp !== 'egen'} /></label>
      {#if f.periodtyp !== 'egen'}<button aria-label="Nästa period" onclick={() => bytPeriod(1)}>›</button>{/if}
    </div>

    <div class="rad">
      <label>Betald av
        <select bind:value={f.betaldAv}>
          {#if f.betaldAv === OKAND}<option value={OKAND} disabled>Välj, kvittot säger {inkommen?.kvitto?.betaldAv}</option>{/if}
          <option value="">Kassan</option>
          {#each installningar.medlemmar as m (m.id)}<option value={m.id}>{m.namn} (eget utlägg)</option>{/each}
        </select>
      </label>
      <label class="vaxer">Notering <input bind:value={f.notering} /></label>
      <label class="ruta"><input type="checkbox" bind:checked={f.uppskattad} /> Uppskattad kostnad</label>
    </div>

    <fieldset>
      <legend>Rader</legend>
      <div class="rad">
        <label class="ruta"><input type="checkbox" bind:checked={f.inklMoms} /> Radbeloppen är med moms</label>
        <label>Moms
          <select bind:value={f.momslage}><option value="summa">En summa för alla rader</option><option value="rad">Per rad</option></select>
        </label>
        {#if f.momslage === 'summa'}
          <label>Momssumma, kr <input class={["n", { aktivt: aktivt === 'momssumma' }]} data-falt="momssumma" onfocus={() => (aktivt = 'momssumma')} inputmode="decimal" bind:value={f.momssumma} /></label>
        {/if}
      </div>
      {#each f.rader as rad, i (i)}
        <div class="kostnadsrad" role="group" aria-label="Rad {i + 1}">
          <div class="rad">
            <label>{f.inklMoms ? 'Belopp med moms' : 'Belopp före moms'} <input class={["n", { aktivt: aktivt === `${i}.belopp` }]} data-falt="{i}.belopp" onfocus={() => (aktivt = `${i}.belopp`)} inputmode="decimal" bind:value={rad.belopp} /></label>
            {#if f.momslage === 'rad'}<label>Moms <input class={["n", { aktivt: aktivt === `${i}.moms` }]} data-falt="{i}.moms" onfocus={() => (aktivt = `${i}.moms`)} inputmode="decimal" bind:value={rad.moms} /></label>{/if}
            <label>Kategori
              <select bind:value={rad.kategori}>
                <option value="" disabled>Välj</option>
                {#each installningar.kategorier as k (k.id)}<option value={k.id}>{k.namn}</option>{/each}
              </select>
            </label>
            <label>Typ
              <select bind:value={rad.lopande}><option value={true}>Löpande</option><option value={false}>Engång</option></select>
            </label>
            <label>Skattekoppling
              <select bind:value={rad.skattekoppling}>{#each Object.entries(KOPPLING) as [id, namn] (id)}<option value={id}>{namn}</option>{/each}</select>
            </label>
            <label>Faller på
              <select bind:value={rad.fallerPa}><option value="alla">Alla</option><option value="brukare">Vissa familjer (bruk)</option></select>
            </label>
            {#if f.rader.length > 1}<button aria-label="Ta bort rad {i + 1}" onclick={() => f.rader.splice(i, 1)}>Ta bort</button>{/if}
          </div>
          {#if rad.fallerPa === 'brukare'}
            <div class="rad">
              {#each installningar.familjer as familj (familj.id)}
                <label class="ruta"><input type="checkbox" value={familj.id} bind:group={rad.brukare} /> {familj.namn}</label>
              {/each}
            </div>
          {/if}
          {@render radsumma(tolkning.belopp[i])}
        </div>
      {/each}
      <button onclick={() => f.rader.push(nyRad())}>Lägg till rad</button>
    </fieldset>

    <p class={["differens", { klar: tolkning.differens === 0 }]} aria-live="polite">
      Skillnad mot totalen: <strong>{tolkning.differens === null ? '–' : `${formateraOre(tolkning.differens, { alltidOre: true })} kr`}</strong>
    </p>

    <fieldset>
      <legend>Underlag</legend>
      <ul>
        {#each underlag as u (u)}
          <li>
            <button class="lank" aria-pressed={u.sha256 === visat?.sha256} onclick={() => (valt = u.sha256)}>{u.fil}</button>
            {#if u.data}<span class="svag">ny</span>{/if}
            <button aria-label="Ta bort {u.fil}" onclick={() => taBort(u.sha256)}>Ta bort</button>
          </li>
        {/each}
      </ul>
      <label>Lägg till underlag
        <input type="file" multiple accept=".pdf,image/*,.heic,.heif" onchange={async (e) => { const falt = e.currentTarget; await laggTill(falt.files!); falt.value = ''; }} />
      </label>
    </fieldset>

  {#if !tolkning.kostnad}
    <ul class="svag" aria-label="Kvar att fylla i">{#each tolkning.fel as rad (rad)}<li>{rad}</li>{/each}</ul>
  {/if}
  <Knapprad {kassa} {post} {spara} {stang} sparbar={tolkning.kostnad !== null} />
  </div>
  </div>
</Dialog>

<style>
  .delad { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.5rem; flex: 1; min-height: 0; }
  /* The bill and the form scroll separately, so the bill stays put when the next field gets focus. */
  .delad > * { overflow-y: auto; scrollbar-gutter: stable; align-content: start; padding: .25rem; }
  @media (max-width: 60rem) { .delad { grid-template-columns: minmax(0, 1fr); grid-template-rows: 45vh auto; } }
  input.aktivt { background: var(--markering); outline: 2px solid var(--accent); }
  .vaxer { flex: 1 1 14rem; }
  .kostnadsrad { border-top: 1px solid var(--linje); margin-top: .75rem; padding: .75rem 0; }
  .kostnadsrad .rad + .rad { margin-top: .6rem; }
  .differens strong { color: var(--varning); font-variant-numeric: tabular-nums; }
  .differens.klar strong { color: var(--accent); }
  ul { padding-left: 1.2rem; }
  fieldset ul { list-style: none; padding: 0; display: grid; gap: .4rem; }
</style>
