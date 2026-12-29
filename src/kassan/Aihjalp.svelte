<script lang="ts">
  import type { Installningar } from '../core/schema.ts';
  import { byggFraga, tolkaSvar, type Svar } from './ai.ts';
  import { kopieraBild } from './webblasare.ts';
  import type { NyttUnderlag } from './inslapp.ts';

  /** Lets an AI chat read the bill by copy and paste. Nothing is sent from here. */
  let { text, bild, kategorier, fyll }: {
    /** The text of the bill, or null when it has none that can be read. */
    text: string | null;
    bild: Pick<NyttUnderlag, 'namn' | 'data'> | null;
    kategorier: Installningar['kategorier'];
    fyll: (svar: Svar) => void;
  } = $props();

  let status = $state('');
  let fel = $state('');
  let svar = $state('');
  /** Shown for copying by hand when the browser refuses. */
  let fraga = $state('');

  async function kopiera() {
    const ny = byggFraga(text, kategorier);
    try {
      await navigator.clipboard.writeText(ny);
      status = 'Frågan är kopierad.';
      fraga = '';
    } catch {
      status = 'Webbläsaren tillät inte kopiering. Markera och kopiera texten här:';
      fraga = ny;
    }
  }

  async function kopieraUnderlag() {
    try {
      await kopieraBild(bild!.namn, bild!.data);
      status = 'Bilden är kopierad.';
    } catch {
      status = 'Bilden gick inte att kopiera. Bifoga filen i chatten i stället.';
    }
  }

  function las() {
    fel = '';
    if (!svar.trim()) return;
    try {
      fyll(tolkaSvar(svar));
      svar = '';
      status = 'Ifyllt från svaret. Kontrollera mot underlaget innan du sparar.';
    } catch (e) {
      fel = (e as Error).message;
    }
  }
</script>

<details>
  <summary>Läs av med en AI-chatt</summary>
  <div class="stapel">
    <p>
      {text !== null
        ? '1. Kopiera frågan och klistra in den i chatten. Texten i underlaget följer med.'
        : bild
          ? '1. Kopiera frågan och sedan bilden, och klistra in båda i chatten.'
          : '1. Kopiera frågan, klistra in den i chatten och bifoga underlaget där.'}
    </p>
    <div class="rad">
      <button onclick={kopiera}>Kopiera frågan</button>
      {#if text === null && bild}<button onclick={kopieraUnderlag}>Kopiera bilden</button>{/if}
      <span class="svag" role="status">{status}</span>
    </div>
    {#if fraga}<textarea readonly rows="4" aria-label="Frågan">{fraga}</textarea>{/if}
    <label>2. Klistra in svaret <textarea rows="3" bind:value={svar} oninput={las}></textarea></label>
    {#if fel}<p class="varning" role="alert">{fel}</p>{/if}
    <p class="svag">Det du klistrar in skickas till chattjänsten, även namn och kundnummer som står i underlaget.</p>
  </div>
</details>

<style>
  .stapel { padding: .5rem 0; }
</style>
