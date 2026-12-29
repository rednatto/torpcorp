<script lang="ts">
  import { tolkaBelopp } from '../core/belopp.ts';
  import { tolkaDatum } from '../core/datum.ts';
  import type { Fil } from '../core/zip.ts';
  import { hittaTraffar, traffVid, type Innehall, type Traff } from './hitta-belopp.ts';
  import { oppnaPdf, pdfresurser, textbitar } from './pdf.ts';
  import { mimetyp } from './webblasare.ts';

  /** Shows a bill. Clicking or selecting something in a PDF calls `valj`, which tells whether it was used. */
  let { namn, data, valj }: { namn: string; data: Fil['data']; valj?: (innehall: Innehall) => boolean } = $props();

  let behallare = $state<HTMLElement>();
  let meddelande = $state('');
  let adress = $state('');
  const arPdf = $derived(/\.pdf$/i.test(namn));

  $effect(() => {
    const url = URL.createObjectURL(new Blob([data], { type: mimetyp(namn) }));
    adress = url;
    meddelande = '';
    return () => URL.revokeObjectURL(url);
  });

  $effect(() => {
    if (!arPdf || !behallare) return;
    const avbrott = new AbortController();
    rita(data, behallare, avbrott.signal).catch((e) => {
      if (avbrott.signal.aborted) return;
      console.error(e);
      meddelande = 'PDF:en går inte att visa här. Öppna den i en egen flik och fyll i för hand.';
    });
    return () => avbrott.abort();
  });

  async function rita(pdfdata: Fil['data'], mal: HTMLElement, signal: AbortSignal) {
    mal.replaceChildren();
    const pdf = await oppnaPdf(pdfdata, pdfresurser());
    signal.addEventListener('abort', () => pdf.loadingTask.destroy());
    const { TextLayer } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    let antal = 0;
    for (let nr = 1; nr <= pdf.numPages; nr++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(nr);
      const scale = mal.clientWidth / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      const tathet = window.devicePixelRatio || 1;

      const sida = document.createElement('div');
      sida.className = 'pdfsida';
      sida.style.cssText = `width:${viewport.width}px;height:${viewport.height}px;--total-scale-factor:${scale}`;
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * tathet);
      canvas.height = Math.floor(viewport.height * tathet);
      const textlager = document.createElement('div');
      textlager.className = 'textlager';
      sida.append(canvas, textlager);
      signal.throwIfAborted();
      mal.append(sida);

      await page.render({ canvas, viewport, ...(tathet !== 1 && { transform: [tathet, 0, 0, tathet, 0, 0] }) }).promise;
      await new TextLayer({ textContentSource: page.streamTextContent(), container: textlager, viewport }).render();
      const traffar = hittaTraffar(await textbitar({ page, viewport }));
      antal += traffar.length;
      if (!valj) continue;
      for (const r of traffar.filter((t) => t.saker || t.datum)) {
        const ruta = document.createElement('div');
        ruta.className = 'beloppsruta';
        ruta.style.cssText = `left:${r.x - 2}px;top:${r.y - 1}px;width:${r.width + 4}px;height:${r.height + 4}px`;
        textlager.before(ruta);
      }
      sida.addEventListener('pointerup', (e) => setTimeout(() => plocka(e, sida, traffar)), { signal });
    }
    if (!antal) meddelande = 'PDF:en har ingen text att klicka på, till exempel för att den är skannad. Fyll i för hand.';
  }

  function plocka(e: PointerEvent, sida: HTMLElement, traffar: Traff[]) {
    meddelande = '';
    const markering = getSelection();
    if (markering && !markering.isCollapsed && sida.contains(markering.anchorNode)) {
      const text = markering.toString().replace(/\s+/g, ' ').trim();
      const ore = tolkaBelopp(text);
      const datum = tolkaDatum(text);
      const anvand = valj!({ text, ...(datum ? { datum } : ore !== null && { ore, saker: true }) });
      meddelande = anvand ? `Hämtade ${text.slice(0, 40)}` : `”${text.slice(0, 40)}” passar inte i det markerade fältet`;
      return;
    }
    const kant = sida.getBoundingClientRect();
    const traff = traffVid(traffar, e.clientX - kant.left, e.clientY - kant.top);
    if (traff && valj!(traff)) meddelande = `Hämtade ${traff.text.slice(0, 40)}`;
  }
</script>

<div class="verktyg">
  <span class="svag" role="status">{meddelande || (!valj ? '' : arPdf ? 'Klicka på belopp, datum eller leverantör för att fylla i.' : 'Fyll i från bilden.')}</span>
  <a href={adress} target="_blank" rel="noopener">Öppna i egen flik</a>
</div>
{#if arPdf}
  <div class="pdf" bind:this={behallare}></div>
{:else}
  <img src={adress} alt="Underlaget {namn}" onerror={() => (meddelande = 'Webbläsaren kan inte visa bilden. Öppna eller ladda ner den i stället.')} />
{/if}

<style>
  /* Room for two lines, so the bill does not move when the text changes. */
  .verktyg { display: flex; justify-content: space-between; gap: 1rem; margin-bottom: .5rem; min-height: 2.9em; }
  .verktyg a { white-space: nowrap; }
  img { max-width: 100%; }
  .pdf :global(.pdfsida) { position: relative; background: #fff; margin-bottom: .75rem; box-shadow: 0 0 0 1px var(--linje); overflow: hidden; }
  .pdf :global(canvas) { display: block; width: 100%; height: 100%; }
  .pdf :global(.beloppsruta) { position: absolute; background: rgb(255 214 0 / .28); border-radius: 2px; pointer-events: none; }
  /* The part of PDF.js's own stylesheet that places invisible, selectable text over the page. */
  .pdf :global(.textlager) {
    position: absolute; inset: 0; overflow: clip; line-height: 1; text-align: initial; transform-origin: 0 0;
    text-size-adjust: none; color-scheme: only light; --scale-round-x: 1px; --scale-round-y: 1px; --min-font-size: 1;
    --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size)); --min-font-size-inv: calc(1 / var(--min-font-size));
  }
  .pdf :global(.textlager :is(span, br)) { color: transparent; position: absolute; white-space: pre; cursor: text; transform-origin: 0 0; }
  .pdf :global(.textlager > :not(.markedContent)), .pdf :global(.textlager .markedContent span:not(.markedContent)) {
    --font-height: 0; --scale-x: 1; --rotate: 0deg;
    font-size: calc(var(--text-scale-factor) * var(--font-height));
    transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
  }
  .pdf :global(.textlager .markedContent) { display: contents; }
</style>
