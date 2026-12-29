<script lang="ts">
  import type { Installningar } from '../core/schema.ts';
  import { KOPPLING } from '../rapport/sammanhang.ts';
  import type { Radformular } from './formular.ts';

  /** The choices for a row that seldom change. The summary always tells what they are. */
  let { rad = $bindable(), familjer }: { rad: Radformular; familjer: Installningar['familjer'] } = $props();

  const faller = $derived(
    rad.fallerPa === 'alla'
      ? 'delas av alla'
      : `faller på ${familjer.filter((f) => rad.brukare.includes(f.id)).map((f) => f.namn).join(', ') || '…'}`,
  );
</script>

<details>
  <summary>{rad.lopande ? 'Löpande' : 'Engång'}, {faller}, skatt: {KOPPLING[rad.skattekoppling].toLowerCase()}</summary>
  <div class="rad">
    <label>Typ
      <select bind:value={rad.lopande}><option value={true}>Löpande</option><option value={false}>Engång</option></select>
    </label>
    <label>Faller på
      <select bind:value={rad.fallerPa}><option value="alla">Alla</option><option value="brukare">Vissa familjer (bruk)</option></select>
    </label>
    <label>Skattekoppling
      <select bind:value={rad.skattekoppling}>{#each Object.entries(KOPPLING) as [id, namn] (id)}<option value={id}>{namn}</option>{/each}</select>
    </label>
  </div>
  {#if rad.fallerPa === 'brukare'}
    <div class="rad">
      {#each familjer as familj (familj.id)}
        <label class="ruta"><input type="checkbox" value={familj.id} bind:group={rad.brukare} /> {familj.namn}</label>
      {/each}
    </div>
  {/if}
</details>

<style>
  .rad { margin-top: .6rem; }
</style>
