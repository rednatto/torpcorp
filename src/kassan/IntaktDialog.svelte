<script lang="ts">
  import { tolkaBelopp } from '../core/belopp.ts';
  import { formateraOre } from '../core/format.ts';
  import { beskrivFel } from '../core/mapp.ts';
  import { Intakt } from '../core/schema.ts';
  import { KOPPLING } from '../rapport/sammanhang.ts';
  import Dialog from './Dialog.svelte';
  import { ledigtId, slug } from '../core/id.ts';
  import type { Kassa } from './kassa.svelte.ts';
  import Knapprad from './Knapprad.svelte';

  let { kassa, post, stang }: { kassa: Kassa; post: Intakt | null; stang: () => void } = $props();

  // svelte-ignore state_referenced_locally
  let f = $state({
    datum: post?.datum ?? kassa.idag,
    beskrivning: post?.beskrivning ?? '',
    belopp: post ? formateraOre(post.belopp, { alltidOre: true }) : '',
    moms: post ? formateraOre(post.moms, { alltidOre: true }) : '',
    betaldAv: post?.betaldAv ?? '',
    skattekoppling: post?.skattekoppling ?? ('oklart' as Intakt['skattekoppling']),
  });

  async function spara() {
    const [belopp, moms] = [tolkaBelopp(f.belopp), f.moms.trim() ? tolkaBelopp(f.moms) : 0];
    if (belopp === null) throw new Error('Skriv ett belopp');
    if (moms === null) throw new Error('Momsen är inget belopp');
    const id = post?.id ?? ledigtId(`${f.datum}-${slug(f.beskrivning)}`, kassa.data.poster.map((p) => p.id));
    const svar = Intakt.safeParse({ typ: 'intakt', id, datum: f.datum, beskrivning: f.beskrivning, ...(f.betaldAv.trim() && { betaldAv: f.betaldAv }), belopp, moms, skattekoppling: f.skattekoppling });
    if (!svar.success) throw new Error(beskrivFel(svar.error).join('\n'));
    await kassa.sparaPost(svar.data);
    stang();
  }
</script>

<Dialog rubrik={post ? 'Ändra intäkt' : 'Ny intäkt'} {stang}>
  <div class="stapel">
    <label>Beskrivning <input bind:value={f.beskrivning} /></label>
    <label>Betald av (frivilligt) <input placeholder="Skogsbolaget" bind:value={f.betaldAv} /></label>
    <div class="rad">
      <label>Datum <input type="date" bind:value={f.datum} /></label>
      <label>Belopp med moms, kr <input class="n" inputmode="decimal" bind:value={f.belopp} /></label>
      <label>Varav moms, kr <input class="n" inputmode="decimal" bind:value={f.moms} /></label>
    </div>
    <label>Skattekoppling <select bind:value={f.skattekoppling}>{#each Object.entries(KOPPLING) as [id, namn] (id)}<option value={id}>{namn}</option>{/each}</select></label>
  </div>
  <Knapprad {kassa} {post} {spara} {stang} />
</Dialog>
