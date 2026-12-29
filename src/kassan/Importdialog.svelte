<script lang="ts">
  import Dialog from './Dialog.svelte';
  import type { Importforslag, Kassa, Sammanfattning } from './kassa.svelte.ts';

  let { kassa, forslag, genomfor, stang }: { kassa: Kassa | null; forslag: Importforslag; genomfor: () => Promise<void>; stang: () => void } = $props();
  let nuvarande = $state.raw<Sammanfattning | null>(null);
  let arbetar = $state(false);
  let fel = $state('');

  $effect(() => {
    kassa?.sammanfattning().then((s) => (nuvarande = s));
  });

  const tid = (t: number | null) =>
    t === null ? '–' : new Date(t).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' });

  async function importera() {
    arbetar = true;
    try {
      await genomfor();
    } catch (e) {
      fel = (e as Error).message;
      arbetar = false;
    }
  }
</script>

<Dialog rubrik="Importera hela kassan" {stang}>
  {#if kassa}<p>Allt som finns i kassan nu ersätts med innehållet i zip-filen.</p>{/if}
  <table>
    <thead><tr><th></th><th class="n">Poster</th><th class="n">Senaste ändring</th></tr></thead>
    <tbody>
      {#if nuvarande}<tr><th scope="row">Finns nu</th><td class="n">{nuvarande.antal}</td><td class="n">{tid(nuvarande.senast)}</td></tr>{/if}
      <tr><th scope="row">I zip-filen</th><td class="n">{forslag.sammanfattning.antal}</td><td class="n">{tid(forslag.sammanfattning.senast)}</td></tr>
    </tbody>
  </table>
  {#if fel}<p class="varning" role="alert">{fel}</p>{/if}
  <div class="knappar">
    <button class="huvud" disabled={arbetar || (kassa !== null && !nuvarande)} onclick={importera}>{kassa ? 'Ersätt allt' : 'Importera'}</button>
    <button disabled={arbetar} onclick={stang}>Avbryt</button>
  </div>
</Dialog>
