<script lang="ts">
  import { tolkaBelopp } from '../core/belopp.ts';
  import { manadAv, manadPlus } from '../core/datum.ts';
  import { formateraKr } from '../core/format.ts';
  import { manadsnamn, SLAG } from '../rapport/sammanhang.ts';
  import Dialog from './Dialog.svelte';
  import type { Kassa } from './kassa.svelte.ts';
  import Knapprad from './Knapprad.svelte';
  import { avgiftsposter, avgiftsrader, forvaltDatum } from './manadsavgifter.ts';

  /** The payments of a whole month at once. */
  let { kassa, stang }: { kassa: Kassa; stang: () => void } = $props();

  // svelte-ignore state_referenced_locally
  let manad = $state(kassa.manad);
  // svelte-ignore state_referenced_locally
  let datum = $state(kassa.idag);
  // svelte-ignore state_referenced_locally
  let rader = $state(avgiftsrader(kassa.data, kassa.manad));

  const valda = $derived(rader.filter((r) => r.vald));
  const summa = $derived(valda.reduce((s, r) => s + (tolkaBelopp(r.belopp) ?? 0), 0));
  const oppna = $derived(rader.filter((r) => !r.klar));
  const alla = $derived(oppna.length > 0 && oppna.every((r) => r.vald));
  const etikettAlla = $derived(valda.length ? 'Avmarkera alla' : 'Markera alla som har kvar att betala');

  /** Clears when anything is checked, or else checks everyone with something left to pay. */
  function vaxlaAlla(ruta: HTMLInputElement) {
    const markera = !valda.length;
    for (const r of rader) r.vald = markera && !r.klar;
    // The browser has already flipped the box, which is wrong when only some rows were checked.
    ruta.checked = markera;
  }

  function byt(steg: number) {
    if (valda.length && !confirm('Byta månad utan att spara det som är ikryssat?')) return;
    manad = manadPlus(manad, steg);
    datum = forvaltDatum(manad, kassa.idag);
    rader = avgiftsrader(kassa.data, manad);
  }

  async function spara() {
    if (manadAv(datum) !== manad) throw new Error(`Välj en dag i ${manadsnamn(manad)}`);
    await kassa.sparaPoster(avgiftsposter(rader, datum, kassa.data));
    stang();
  }
</script>

<Dialog rubrik="Månadens avgifter" mellan {stang}>
  <div class="rad">
    <button aria-label="Föregående månad" onclick={() => byt(-1)}>‹</button>
    <strong class="manad" aria-live="polite">{manadsnamn(manad)}</strong>
    <button aria-label="Nästa månad" onclick={() => byt(1)}>›</button>
    <label>Betalningsdag <input type="date" bind:value={datum} /></label>
  </div>

  {#if rader.length}
    <div class="tabell">
      <table>
        <thead>
          <tr>
            <th><input
              type="checkbox" aria-label={etikettAlla} title={etikettAlla} disabled={!oppna.length && !valda.length}
              checked={alla} indeterminate={valda.length > 0 && !alla} onchange={(e) => vaxlaAlla(e.currentTarget)}
            /></th>
            <th>Vem</th><th class="n">Betalt, kr</th><th class="n">Redan registrerat</th><th class="n">Kvar till och med månaden</th>
          </tr>
        </thead>
        <tbody>
          {#each rader as r (r.nyckel)}
            <tr>
              <td><input type="checkbox" id={r.nyckel} bind:checked={r.vald} /></td>
              <td>
                <label for={r.nyckel}>{r.slag === 'bruksavgift' ? `${SLAG.bruksavgift}, ${r.namn}` : r.namn}</label>
                {#if r.slag === 'bruksavgift' && r.betalare.length > 1}
                  <select aria-label="Vem betalade för {r.namn}" bind:value={r.medlem}>{#each r.betalare as b (b.id)}<option value={b.id}>{b.namn}</option>{/each}</select>
                {/if}
              </td>
              <td class="n"><input class="n" aria-label="Belopp för {r.namn}" inputmode="decimal" bind:value={r.belopp} oninput={() => (r.vald = r.belopp.trim() !== '')} /></td>
              <td class="n">{r.registrerat ? formateraKr(r.registrerat) : '–'}</td>
              <td class="n">{formateraKr(r.kvar)}{r.kvar < 0 ? ' tillgodo' : ''}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p>{valda.length} ikryssade, {formateraKr(summa)}</p>
  {:else}
    <p>Ingen har något månadsbelopp i {manadsnamn(manad)}. Lägg in dem under Inställningar.</p>
  {/if}
  <p class="svag">Betalade någon en annan dag, spara de andra först och öppna listan igen. Insatser läggs in med Ny inbetalning.</p>
  <Knapprad {kassa} post={null} {spara} {stang} sparbar={valda.length > 0} etikett="Spara {valda.length || ''}" />
</Dialog>

<style>
  .rad { margin-bottom: .75rem; }
  .manad { align-self: center; min-width: 6rem; text-align: center; }
  td label { display: inline; }
  td input.n { width: 7.5rem; }
</style>
