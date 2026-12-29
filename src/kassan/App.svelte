<script lang="ts">
  import { onMount } from 'svelte';
  import { Datafel } from '../core/mapp.ts';
  import type { Post } from '../core/schema.ts';
  import { arMedData } from '../core/berakna.ts';
  import type { Fil } from '../core/zip.ts';
  import { minns, spara, sokvagar } from './databas.ts';
  import Avgiftsdialog from './Avgiftsdialog.svelte';
  import Importdialog from './Importdialog.svelte';
  import InbetalningDialog from './InbetalningDialog.svelte';
  import { sorteraInslapp, type Inkommen } from './inslapp.ts';
  import Installningsvy from './Installningsvy.svelte';
  import IntaktDialog from './IntaktDialog.svelte';
  import { granskaExport, Kassa, type Importforslag } from './kassa.svelte.ts';
  import Kallval from './Kallval.svelte';
  import KostnadDialog from './KostnadDialog.svelte';
  import type { Lagring } from './lagring.ts';
  import { Mapplagring } from './mapplagring.ts';
  import Planeringsvy from './Planeringsvy.svelte';
  import Postvy from './Postvy.svelte';
  import Rapportvy from './Rapportvy.svelte';
  import { kanOppnaMapp, laddaNer } from './webblasare.ts';
  import { Webblagring } from './webblagring.ts';

  const VYER = { poster: 'Poster', planering: 'Planering', rapport: 'Rapport', installningar: 'Inställningar' };

  let kassa = $state.raw<Kassa | null>(null);
  let tidigareMapp = $state.raw<FileSystemDirectoryHandle | null>(null);
  /** A chosen folder without any data in it. */
  let tomLagring = $state.raw<Mapplagring | null>(null);
  let laddar = $state(true);
  let fel = $state.raw<string[]>([]);
  let vy = $state<keyof typeof VYER>('poster');
  let ar = $state(new Date().getFullYear());
  let ko = $state.raw<Inkommen[]>([]);
  let forslag = $state.raw<Importforslag | null>(null);
  let oppen = $state.raw<{ typ: Post['typ']; post: Post | null; inkommen: Inkommen | null; manuell?: boolean; nyckel: number } | null>(null);
  let avgifter = $state(false);
  let nyckel = 0;
  let drar = $state(false);
  let filval: HTMLInputElement;

  const alternativ = $derived(kassa ? arMedData(kassa.data, kassa.manad).toReversed() : []);
  $effect(() => {
    if (alternativ.length && !alternativ.includes(ar)) ar = alternativ[0]!;
  });

  /** Shows what went wrong instead of failing silently. */
  async function forsok(gor: () => Promise<void>) {
    fel = [];
    try {
      await gor();
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      console.error(e);
      fel = e instanceof Datafel ? e.fel : [e instanceof Error ? e.message : String(e)];
    }
  }

  onMount(() =>
    forsok(async () => {
      try {
        const mapp = kanOppnaMapp() ? await minns<FileSystemDirectoryHandle>('mapp') : undefined;
        if (mapp) {
          tidigareMapp = mapp;
          if ((await mapp.queryPermission?.({ mode: 'readwrite' })) === 'granted') await oppnaMapp(mapp);
        } else if ((await sokvagar()).length) {
          kassa = await Kassa.oppna(new Webblagring());
        }
      } finally {
        laddar = false;
      }
    }),
  );

  async function oppnaMapp(mapp: FileSystemDirectoryHandle) {
    const lagring = new Mapplagring(mapp);
    await lagring.aterstall();
    tomLagring = null;
    if ((await lagring.lista()).includes('installningar.json')) {
      kassa = await Kassa.oppna(lagring);
      await spara('mapp', mapp);
    } else {
      tomLagring = lagring;
      kassa = null;
    }
  }

  async function valjMapp() {
    await oppnaMapp(await window.showDirectoryPicker!({ mode: 'readwrite', id: 'torpkassa' }));
  }

  async function oppnaTidigare() {
    if ((await tidigareMapp!.requestPermission?.({ mode: 'readwrite' })) !== 'granted') {
      throw new Error('Webbläsaren fick inte tillgång till mappen');
    }
    await oppnaMapp(tidigareMapp!);
  }

  async function skapaNy(lagring: Lagring) {
    const ny = await Kassa.skapa(lagring);
    if (lagring instanceof Mapplagring) await oppnaMapp(lagring.rot);
    else kassa = ny;
    vy = 'installningar';
  }

  async function taEmot(filer: Iterable<File>) {
    const lasta = await Promise.all(
      [...filer].map(async (f) => ({ namn: f.name, data: new Uint8Array(await f.arrayBuffer()) as Fil['data'] })),
    );
    if (!lasta.length) return;
    const inslapp = await sorteraInslapp(lasta);
    if (inslapp.typ === 'export') {
      forslag = await granskaExport(inslapp.filer);
      return;
    }
    fel = inslapp.fel;
    if (!inslapp.inkomna.length) return;
    if (!kassa) {
      fel = [...fel, 'Öppna eller importera en kassa innan du lägger till underlag'];
      return;
    }
    ko = [...ko, ...inslapp.inkomna];
    if (!oppen && !avgifter) nasta();
  }

  function nasta() {
    const [forst, ...ovriga] = ko;
    ko = ovriga;
    oppen = forst ? { typ: 'kostnad', post: null, inkommen: forst, nyckel: ++nyckel } : null;
  }

  const oppna = (typ: Post['typ'], post: Post | null = null) => (oppen = { typ, post, inkommen: null, nyckel: ++nyckel });

  async function genomforImport() {
    if (!kassa) {
      const lagring = tomLagring ?? new Webblagring();
      await lagring.ersatt(forslag!.filer);
      if (tomLagring) await oppnaMapp(tomLagring.rot);
      else kassa = await Kassa.oppna(lagring);
    } else {
      await kassa.ersatt(forslag!);
    }
    forslag = null;
  }

  async function exportera() {
    const { zip, fel: brister } = await kassa!.exportera();
    if (brister.length && !confirm(`Exporten går inte att importera igen förrän detta är åtgärdat:\n\n${brister.join('\n')}\n\nSpara den ändå?`)) return;
    const nu = new Date();
    const tva = (n: number) => String(n).padStart(2, '0');
    laddaNer(zip, `torpkassa-${kassa!.idag}-${tva(nu.getHours())}${tva(nu.getMinutes())}.zip`, 'application/zip');
    if (!brister.length) await kassa!.zipSparad();
  }

  function slapp(e: DragEvent) {
    e.preventDefault();
    drar = false;
    if (e.dataTransfer?.files.length) forsok(() => taEmot(e.dataTransfer!.files));
  }

  function fore(e: BeforeUnloadEvent) {
    if (kassa?.osparat || oppen || avgifter) e.preventDefault();
  }
</script>

<svelte:window
  onbeforeunload={fore}
  ondrop={slapp}
  ondragover={(e) => {
    e.preventDefault();
    drar = true;
  }}
  ondragleave={(e) => {
    if (!e.relatedTarget) drar = false;
  }}
/>

{#snippet importexport()}
  <button onclick={() => filval.click()}>Importera</button>
  <button onclick={() => forsok(exportera)}>Exportera</button>
{/snippet}

<input
  bind:this={filval}
  type="file"
  multiple
  hidden
  accept=".zip,.pdf,.txt,image/*,.heic,.heif"
  onchange={async (e) => {
    const falt = e.currentTarget;
    await forsok(() => taEmot(falt.files!));
    falt.value = '';
  }}
/>

<header>
  <div>
    <h1>Kassan</h1>
    {#if kassa}<span class="svag">{kassa.lagring.typ === 'mapp' ? `Mappen ${kassa.lagring.namn}` : kassa.lagring.namn}</span>{/if}
  </div>
  {#if kassa}
    <nav aria-label="Vyer">
      {#each Object.entries(VYER) as [id, namn] (id)}
        <button aria-current={vy === id ? 'page' : undefined} onclick={() => (vy = id as keyof typeof VYER)}>{namn}</button>
      {/each}
    </nav>
    {#if kassa.lagring.typ === 'webb'}
      <div class="rad">{@render importexport()}</div>
    {:else}
      <details>
        <summary>Mer</summary>
        <div class="stapel">
          {@render importexport()}
          <button onclick={() => forsok(valjMapp)}>Byt mapp</button>
        </div>
      </details>
    {/if}
  {/if}
</header>

<main class={{ drar }}>
  {#if fel.length}
    <div class="varning" role="alert">
      {#each fel as rad, i (i)}<p>{rad}</p>{/each}
      <button onclick={() => (fel = [])}>Stäng</button>
    </div>
  {/if}

  {#if laddar}
    <p class="svag">Öppnar …</p>
  {:else if kassa}
    {#if kassa.osparat}
      <p class="varning">Det finns ändringar sedan den senast sparade zip-filen. <button class="lank" onclick={() => forsok(exportera)}>Exportera nu</button></p>
    {/if}
    {#each kassa.anmarkningar as rad (rad)}<p class="varning">{rad}</p>{/each}

    {#if vy === 'poster'}
      <Postvy {kassa} bind:ar {alternativ} {oppna} oppnaAvgifter={() => (avgifter = true)} valjFiler={() => filval.click()} />
    {:else if vy === 'planering'}
      <Planeringsvy {kassa} {alternativ} />
    {:else if vy === 'rapport'}
      <Rapportvy {kassa} bind:ar {alternativ} />
    {:else}
      <Installningsvy {kassa} />
    {/if}
  {:else if tomLagring}
    <section class="start">
      <h2>Mappen {tomLagring.namn} har ingen kassa än</h2>
      <p>Skapa en ny kassa i mappen, eller importera en zip-fil till den.</p>
      <div class="knappar">
        <button class="huvud" onclick={() => forsok(() => skapaNy(tomLagring!))}>Skapa ny kassa här</button>
        <button onclick={() => filval.click()}>Importera zip</button>
        <button onclick={() => (tomLagring = null)}>Avbryt</button>
      </div>
    </section>
  {:else}
    <section class="start">
      <h2>Öppna kassan</h2>
      {#if kanOppnaMapp()}
        <p>Välj mappen med torpkassans data. Allt stannar på din dator.</p>
        <div class="knappar">
          {#if tidigareMapp}
            <button class="huvud" onclick={() => forsok(oppnaTidigare)}>Öppna {tidigareMapp.name}</button>
          {/if}
          <button class={{ huvud: !tidigareMapp }} onclick={() => forsok(valjMapp)}>Välj mapp</button>
        </div>
        <p class="svag">Utan mapp: <button class="lank" onclick={() => filval.click()}>importera en zip-fil</button> till en arbetskopia i webbläsaren.</p>
      {:else}
        <p>Importera den senaste zip-filen med torpkassans data. Allt stannar på din dator. Spara en ny zip med Exportera när du är klar.</p>
        <div class="knappar">
          <button class="huvud" onclick={() => filval.click()}>Importera</button>
          <button onclick={() => forsok(() => skapaNy(new Webblagring()))}>Börja en ny kassa</button>
        </div>
      {/if}
    </section>
  {/if}
</main>

{#if kassa && oppen}
  {#key oppen.nyckel}
    {#if oppen.typ === 'kostnad' && !oppen.post && !oppen.inkommen && !oppen.manuell}
      <Kallval
        taEmot={(filer) => {
          oppen = null;
          forsok(() => taEmot(filer));
        }}
        manuellt={() => (oppen = { ...oppen!, manuell: true, nyckel: ++nyckel })}
        stang={nasta}
      />
    {:else if oppen.typ === 'kostnad'}
      <KostnadDialog {kassa} post={oppen.post?.typ === 'kostnad' ? oppen.post : null} inkommen={oppen.inkommen} kvar={ko.length} stang={nasta} />
    {:else if oppen.typ === 'inbetalning'}
      <InbetalningDialog {kassa} post={oppen.post?.typ === 'inbetalning' ? oppen.post : null} stang={nasta} />
    {:else}
      <IntaktDialog {kassa} post={oppen.post?.typ === 'intakt' ? oppen.post : null} stang={nasta} />
    {/if}
  {/key}
{/if}

{#if kassa && avgifter}
  <Avgiftsdialog
    {kassa}
    stang={() => {
      avgifter = false;
      nasta();
    }}
  />
{/if}

{#if forslag}
  <Importdialog {kassa} {forslag} genomfor={genomforImport} stang={() => (forslag = null)} />
{/if}

<style>
  header { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.5rem; padding: .9rem 1.25rem; border-bottom: 1px solid var(--linje); }
  nav { display: flex; flex-wrap: wrap; gap: .25rem; margin-right: auto; }
  nav button { border-color: transparent; background: none; }
  nav button[aria-current] { background: var(--yta); border-color: var(--linje); font-weight: 600; }
  main { max-width: 90rem; margin: 0 auto; padding: 1.25rem; min-height: calc(100vh - 5rem); }
  main.drar { outline: 3px dashed var(--accent); outline-offset: -.5rem; }
  details { position: relative; }
  details > div { position: absolute; right: 0; top: 1.8rem; z-index: 2; padding: .75rem; background: var(--yta); border: 1px solid var(--linje); border-radius: .5rem; }
  .start { max-width: 36rem; margin: 3rem auto; }
</style>
