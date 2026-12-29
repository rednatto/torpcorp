<script lang="ts">
  import { tolkaBelopp } from '../core/belopp.ts';
  import { formateraOre } from '../core/format.ts';
  import { beskrivFel } from '../core/mapp.ts';
  import { Inbetalning } from '../core/schema.ts';
  import { SLAG } from '../rapport/sammanhang.ts';
  import Dialog from './Dialog.svelte';
  import { ledigtId, slug } from '../core/id.ts';
  import type { Kassa } from './kassa.svelte.ts';
  import Knapprad from './Knapprad.svelte';

  let { kassa, post, stang }: { kassa: Kassa; post: Inbetalning | null; stang: () => void } = $props();

  // svelte-ignore state_referenced_locally
  let f = $state({
    datum: post?.datum ?? kassa.idag,
    medlem: post?.medlem ?? '',
    belopp: post ? formateraOre(post.belopp, { alltidOre: true }) : '',
    slag: post?.slag ?? ('medlemsavgift' as Inbetalning['slag']),
  });

  async function spara() {
    const belopp = tolkaBelopp(f.belopp);
    if (!f.medlem) throw new Error('Välj medlem');
    if (belopp === null) throw new Error('Skriv ett belopp');
    const id = post?.id ?? ledigtId(`${f.datum}-${slug(`${f.slag}-${f.medlem}`)}`, kassa.data.poster.map((p) => p.id));
    const svar = Inbetalning.safeParse({ typ: 'inbetalning', id, datum: f.datum, medlem: f.medlem, belopp, slag: f.slag });
    if (!svar.success) throw new Error(beskrivFel(svar.error).join('\n'));
    await kassa.sparaPost(svar.data);
    stang();
  }
</script>

<Dialog rubrik={post ? 'Ändra inbetalning' : 'Ny inbetalning'} {stang}>
  <div class="stapel">
    <label>Medlem
      <select bind:value={f.medlem}>
        <option value="" disabled>Välj</option>
        {#each kassa.data.installningar.medlemmar as m (m.id)}<option value={m.id}>{m.namn}</option>{/each}
      </select>
    </label>
    <label>Slag <select bind:value={f.slag}>{#each Object.entries(SLAG) as [id, namn] (id)}<option value={id}>{namn}</option>{/each}</select></label>
    <div class="rad">
      <label>Datum <input type="date" bind:value={f.datum} /></label>
      <label>Belopp, kr <input class="n" inputmode="decimal" bind:value={f.belopp} /></label>
    </div>
    <p class="svag">Egna utlägg läggs in som en kostnad betald av medlemmen, inte här.</p>
  </div>
  <Knapprad {kassa} {post} {spara} {stang} />
</Dialog>
