<script lang="ts">
  import Dialog from './Dialog.svelte';

  /** The first step for a new cost. `taEmot` gets the chosen files, one cost for each. */
  let { taEmot, manuellt, stang }: { taEmot: (filer: File[]) => void; manuellt: () => void; stang: () => void } = $props();
  let filval: HTMLInputElement;
</script>

<Dialog rubrik="Ny kostnad" {stang}>
  <input
    bind:this={filval} type="file" multiple hidden accept=".pdf,.zip,.txt,image/*,.heic,.heif"
    onchange={(e) => e.currentTarget.files!.length && taEmot([...e.currentTarget.files!])}
  />
  <div class="val">
    <button class="huvud" onclick={() => filval.click()}><strong>Välj underlag</strong> PDF, bild eller fil från Kvitto. Flera filer blir en kostnad var.</button>
    <button onclick={manuellt}><strong>Fyll i för hand</strong> När det inte finns något underlag. Det går att lägga till senare.</button>
  </div>
  <div class="knappar"><button onclick={stang}>Avbryt</button></div>
</Dialog>

<style>
  .val { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: .75rem; }
  .val button { padding: 1.25rem; text-align: left; }
  strong { display: block; font-size: 1.1rem; }
</style>
