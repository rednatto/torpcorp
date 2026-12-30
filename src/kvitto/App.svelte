<script lang="ts">
  import { lokaltDatum } from '../core/datum.ts';
  import { namnUrLank } from '../core/kvittolank.ts';
  import { sha256 } from '../core/mapp.ts';
  import { STANDARDKATEGORIER } from '../core/standardkategorier.ts';
  import { packa, type Filer } from '../core/zip.ts';
  import { byggPaket, type Bilaga, type Kvittoformular, type Paket } from './paket.ts';

  const tomt = (betaldAv = ''): Kvittoformular => ({ betaldAv, belopp: '', datum: lokaltDatum(new Date()), kategori: '', leverantor: '', notering: '' });

  let f = $state(tomt());
  /** The choice for a name that is not in the list. */
  const ANNAT = '?';
  let namn = $state.raw<string[]>([]);
  let annat = $state(false);

  /** The names come with the link and are remembered, so the plain address works after the first visit. */
  function lasNamn() {
    const nya = namnUrLank(location.hash);
    try {
      if (nya) localStorage.setItem('namn', JSON.stringify(nya));
      const sparade: unknown = JSON.parse(localStorage.getItem('namn') ?? '[]');
      namn = nya ?? (Array.isArray(sparade) ? sparade.filter((n) => typeof n === 'string') : []);
    } catch {
      namn = nya ?? [];
    }
    annat = f.betaldAv !== '' && !namn.includes(f.betaldAv);
  }
  lasNamn();

  function valjNamn(val: string) {
    annat = val === ANNAT;
    f.betaldAv = annat ? '' : val;
  }
  let bilagor = $state.raw<Bilaga[]>([]);
  let laser = $state(false);
  let fel = $state('');
  let klart = $state('');

  /** Phones have a share sheet with the mail app in it. On a computer a zip is easier to attach. */
  const mobil = typeof navigator.canShare === 'function' && matchMedia('(pointer: coarse)').matches;

  async function valjFiler(falt: HTMLInputElement) {
    laser = true;
    try {
      const nya = await Promise.all(
        [...falt.files!].map(async (fil) => ({ fil, sha256: await sha256(new Uint8Array(await fil.arrayBuffer())) })),
      );
      const finns = new Set(bilagor.map((b) => b.sha256));
      bilagor = [...bilagor, ...nya.filter((b) => !finns.has(b.sha256))];
    } catch {
      fel = 'Filen gick inte att läsa. Försök igen.';
    } finally {
      laser = false;
      falt.value = '';
    }
  }

  function bygg(): Paket | null {
    fel = '';
    klart = '';
    try {
      return byggPaket($state.snapshot(f), bilagor);
    } catch (e) {
      fel = (e as Error).message;
      return null;
    }
  }

  async function dela() {
    const paket = bygg();
    if (!paket) return;
    const innehall = { files: paket.filer, title: `Kvitto från ${f.betaldAv.trim()}` };
    if (!navigator.canShare(innehall)) return laddaNer(paket);
    try {
      await navigator.share(innehall);
      klart = 'Klart. Kontrollera att mejlet skickades.';
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') await laddaNer(paket);
    }
  }

  async function laddaNer(paket = bygg()) {
    if (!paket) return;
    const filer: Filer = new Map();
    for (const fil of paket.filer) {
      filer.set(fil.name, { data: new Uint8Array(await fil.arrayBuffer()), andrad: fil.lastModified });
    }
    const adress = URL.createObjectURL(new Blob([packa(filer)], { type: 'application/zip' }));
    Object.assign(document.createElement('a'), { href: adress, download: `${paket.namn}.zip` }).click();
    setTimeout(() => URL.revokeObjectURL(adress), 60_000);
    klart = `Filen ${paket.namn}.zip är nedladdad. Bifoga den i ett mejl till den som sköter kassan.`;
  }

  function nytt() {
    f = tomt(f.betaldAv);
    bilagor = [];
    klart = '';
  }
</script>

<svelte:window onhashchange={lasNamn} />

<main>
  <h1>Kvitto till torpkassan</h1>
  <p class="svag">Fyll i, bifoga kvittot och skicka det med din egen mejl. Sidan laddar inte upp något{namn.length ? ', och sparar bara listan med namn i den här webbläsaren' : ' och sparar inget'}.</p>

  <form class="stapel" onsubmit={(e) => { e.preventDefault(); if (mobil) dela(); else laddaNer(); }}>
    <label>Foto eller PDF
      <input type="file" multiple accept="image/*,application/pdf" onchange={(e) => valjFiler(e.currentTarget)} />
    </label>
    {#if bilagor.length}
      <ul>
        {#each bilagor as b (b.sha256)}
          <li>{b.fil.name} <button type="button" aria-label="Ta bort {b.fil.name}" onclick={() => (bilagor = bilagor.filter((x) => x !== b))}>Ta bort</button></li>
        {/each}
      </ul>
    {/if}
    {#if namn.length}
      <label>Vem har betalat?
        <select required bind:value={() => (annat ? ANNAT : f.betaldAv), valjNamn}>
          <option value="" disabled>Välj</option>
          {#each namn as n (n)}<option value={n}>{n}</option>{/each}
          <option value={ANNAT}>Någon annan …</option>
        </select>
      </label>
    {/if}
    {#if annat || !namn.length}
      <label>{namn.length ? 'Namn' : 'Vem har betalat?'} <input required autocomplete="name" bind:value={f.betaldAv} /></label>
    {/if}
    <label>Belopp med moms, kr <input required inputmode="decimal" autocomplete="off" bind:value={f.belopp} /></label>
    <label>Datum <input type="date" required bind:value={f.datum} /></label>
    <label>Kategori
      <select bind:value={f.kategori}>
        <option value="">Vet inte</option>
        {#each STANDARDKATEGORIER as k (k.id)}<option>{k.namn}</option>{/each}
      </select>
    </label>
    <label>Vad gäller det? <input required placeholder="Bensin till röjsågen" bind:value={f.notering} /></label>
    <label>Var är det köpt? (frivilligt) <input placeholder="Macken" bind:value={f.leverantor} /></label>

    {#if fel}<p class="varning fel" role="alert">{fel}</p>{/if}
    <button class="huvud" disabled={laser}>{laser ? 'Läser filen …' : mobil ? 'Dela till mejlen' : 'Ladda ner zip att bifoga'}</button>
    {#if mobil}<button type="button" class="lank" onclick={() => laddaNer()}>Ladda ner en zip i stället</button>{/if}
    {#if !bilagor.length}<p class="svag">Ingen bild eller PDF är vald än.</p>{/if}
  </form>

  {#if klart}
    <p role="status">{klart}</p>
    <button onclick={nytt}>Nytt kvitto</button>
  {/if}
</main>

<style>
  main { max-width: 30rem; margin: 0 auto; padding: 1.25rem 1rem 3rem; }
  form { margin-top: 1rem; gap: 1rem; }
  input, select { width: 100%; min-height: 2.75rem; }
  button { min-height: 2.75rem; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: flex; justify-content: space-between; align-items: center; gap: .75rem; overflow-wrap: anywhere; }
  .fel { white-space: pre-line; }
</style>
