<script lang="ts">
  import { arAv } from '../core/datum.ts';
  import { formateraKr } from '../core/format.ts';
  import { kostnadsrubrik } from '../core/rubrik.ts';
  import type { Post } from '../core/schema.ts';
  import { SLAG } from '../rapport/sammanhang.ts';
  import type { Kassa } from './kassa.svelte.ts';

  let { kassa, ar = $bindable(), alternativ, oppna, oppnaAvgifter, valjFiler }: {
    kassa: Kassa;
    ar: number;
    alternativ: number[];
    oppna: (typ: Post['typ'], post?: Post) => void;
    oppnaAvgifter: () => void;
    valjFiler: () => void;
  } = $props();

  const poster = $derived(
    kassa.data.poster
      .filter((p) => arAv(p.datum) === ar)
      .toSorted((a, b) => (`${a.datum} ${a.id}` < `${b.datum} ${b.id}` ? 1 : -1)),
  );
  const medlem = (id: string) => kassa.data.installningar.medlemmar.find((m) => m.id === id)?.namn ?? id;
  const rubrik = (p: Post) =>
    p.typ === 'kostnad' ? kostnadsrubrik(p) : p.typ === 'intakt' ? p.beskrivning : `${SLAG[p.slag]}, ${medlem(p.medlem)}`;
  const TYP = { kostnad: 'Kostnad', inbetalning: 'Inbetalning', intakt: 'Intäkt' };
</script>

<div class="rad">
  <label>År <select bind:value={ar}>{#each alternativ as a (a)}<option value={a}>{a}</option>{/each}</select></label>
  <button class="huvud" onclick={() => oppna('kostnad')}>Ny kostnad</button>
  <button onclick={oppnaAvgifter}>Månadens avgifter</button>
  <button onclick={() => oppna('inbetalning')}>Ny inbetalning</button>
  <button onclick={() => oppna('intakt')}>Ny intäkt</button>
  <button onclick={valjFiler}>Lägg till filer</button>
</div>
<p class="svag">Du kan också släppa PDF:er, bilder, kvitton och zip-filer var som helst på sidan.</p>

{#if poster.length}
  <div class="tabell">
    <table>
      <thead><tr><th>Datum</th><th>Post</th><th>Typ</th><th>Betald av</th><th class="n">Belopp</th></tr></thead>
      <tbody>
        {#each poster as p (p.id)}
          <tr>
            <td class="datum">{p.datum}</td>
            <td>
              <button class="lank" onclick={() => oppna(p.typ, p)}>{rubrik(p)}</button>
              {#if p.typ === 'kostnad' && p.leverantor && p.leverantor !== rubrik(p)}<span class="svag">{p.leverantor}</span>{/if}
              {#if p.typ === 'kostnad' && p.uppskattad}<span class="marke">uppskattad</span>{/if}
            </td>
            <td>{TYP[p.typ]}</td>
            <td>{p.typ === 'kostnad' ? (p.betaldAv === 'kassan' ? 'Kassan' : medlem(p.betaldAv.medlem)) : p.typ === 'inbetalning' ? medlem(p.medlem) : (p.betaldAv ?? '')}</td>
            <td class="n">{formateraKr(p.typ === 'kostnad' ? -p.total : p.belopp)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <p>Inga poster för {ar} än.</p>
{/if}

<style>
  .datum { white-space: nowrap; }
</style>
