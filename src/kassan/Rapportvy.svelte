<script lang="ts">
  import { berakna } from '../core/berakna.ts';
  import { rapport } from '../rapport/rapport.ts';
  import type { Kassa } from './kassa.svelte.ts';
  import { laddaNer } from './webblasare.ts';

  let { kassa, ar = $bindable(), alternativ }: { kassa: Kassa; ar: number; alternativ: number[] } = $props();

  const sida = $derived(rapport(kassa.data, berakna(kassa.data, ar, kassa.manad), { underlagslankar: false }));
  let adress = $state('');
  $effect(() => {
    const ny = URL.createObjectURL(new Blob([sida], { type: 'text/html' }));
    adress = ny;
    return () => URL.revokeObjectURL(ny);
  });
</script>

<div class="rad">
  <label>År <select bind:value={ar}>{#each alternativ as a (a)}<option value={a}>{a}</option>{/each}</select></label>
  <button class="huvud" onclick={() => laddaNer(sida, `torpkassan-${ar}.html`, 'text/html')}>Spara rapporten som fil</button>
</div>
<p class="svag">Filen går att mejla till alla medlemmar. Exportera ger en zip med samma rapport och länkar till underlagen.</p>
{#if adress}<iframe src={adress} title="Rapport för {ar}"></iframe>{/if}

<style>
  iframe { width: 100%; height: calc(100vh - 14rem); min-height: 30rem; border: 1px solid var(--linje); border-radius: .5rem; }
</style>
