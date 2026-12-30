<script lang="ts">
  import { untrack } from 'svelte';
  import { tolkaBelopp } from '../core/belopp.ts';
  import { formateraOre } from '../core/format.ts';
  import { kvittolank } from '../core/kvittolank.ts';
  import { beskrivFel } from '../core/mapp.ts';
  import { Installningar, type Post } from '../core/schema.ts';
  import { ledigtId, slug } from '../core/id.ts';
  import type { Kassa } from './kassa.svelte.ts';

  let { kassa }: { kassa: Kassa } = $props();

  type Rad = { id: string; namn: string };
  let familjer = $state<(Rad & { andel: number })[]>([]);
  let medlemmar = $state<(Rad & { familj: string })[]>([]);
  let kategorier = $state<Rad[]>([]);
  let datum = $state('');
  let saldo = $state('');
  let meddelande = $state('');
  let fel = $state(false);

  function las() {
    const i = structuredClone(kassa.data.installningar);
    ({ familjer, medlemmar, kategorier } = i);
    datum = i.ingaendeSaldo.datum;
    saldo = formateraOre(i.ingaendeSaldo.belopp, { alltidOre: true });
  }
  /** An import can replace the settings while they are shown. */
  const sparade = $derived(kassa.data.installningar);
  $effect.pre(() => {
    void sparade;
    untrack(las);
  });

  const lank = $derived(
    kvittolank(new URL('../kvitto/', location.href.split('#')[0]).href, kassa.data.installningar.medlemmar.map((m) => m.namn)),
  );
  let lankstatus = $state('');
  async function kopieraLank() {
    try {
      await navigator.clipboard.writeText(lank);
      lankstatus = 'Länken är kopierad.';
    } catch {
      lankstatus = 'Webbläsaren tillät inte kopiering. Markera länken och kopiera den.';
    }
  }

  /** Ids that posts or the plan point at. Those rows cannot be removed. */
  const anvanda = $derived.by(() => {
    const { plan, bruksavgifter } = kassa.data.installningar;
    const id = (p: Post): string[] => {
      if (p.typ === 'inbetalning') return [`medlem ${p.medlem}`];
      if (p.typ === 'intakt') return [];
      return [
        ...(p.betaldAv === 'kassan' ? [] : [`medlem ${p.betaldAv.medlem}`]),
        ...p.delar.flatMap((d) => [`kategori ${d.kategori}`, ...(d.fallerPa === 'alla' ? [] : d.fallerPa.brukare.map((f) => `familj ${f}`))]),
      ];
    };
    return new Set([
      'kategori fastighetsavgift',
      ...kassa.data.poster.flatMap(id),
      ...plan.filter((p) => p.manadsbelopp).map((p) => `medlem ${p.medlem}`),
      ...bruksavgifter.filter((b) => b.manadsbelopp).map((b) => `familj ${b.familj}`),
      ...medlemmar.map((m) => `familj ${m.familj}`),
    ]);
  });

  /** New rows get their id from the name when they are saved. */
  function medId<T extends Rad>(rader: T[]): T[] {
    const upptagna = rader.map((r) => r.id).filter(Boolean);
    return rader.map((r) => {
      if (r.id) return r;
      const id = ledigtId(slug(r.namn), upptagna);
      upptagna.push(id);
      return { ...r, id };
    });
  }

  async function spara() {
    fel = true;
    const belopp = tolkaBelopp(saldo);
    if (belopp === null) return void (meddelande = 'Ingående saldo är inget belopp');
    const { plan, bruksavgifter } = kassa.data.installningar;
    const nyaFamiljer = medId($state.snapshot(familjer));
    const nyaMedlemmar = medId($state.snapshot(medlemmar));
    const finns = (rader: Rad[], id: string) => rader.some((r) => r.id === id);
    const svar = Installningar.safeParse({
      familjer: nyaFamiljer,
      medlemmar: nyaMedlemmar,
      // Rows of 0 kr are all that can be left for someone who has been removed.
      plan: plan.filter((p) => finns(nyaMedlemmar, p.medlem) || p.manadsbelopp),
      bruksavgifter: bruksavgifter.filter((b) => finns(nyaFamiljer, b.familj) || b.manadsbelopp),
      kategorier: medId($state.snapshot(kategorier)),
      ingaendeSaldo: { datum, belopp },
    });
    if (!svar.success) return void (meddelande = beskrivFel(svar.error).join('\n'));
    try {
      await kassa.sparaInstallningar(svar.data);
      las();
      fel = false;
      meddelande = 'Sparat.';
    } catch (e) {
      meddelande = (e as Error).message;
    }
  }
</script>

<div class="stapel vy" oninput={() => (meddelande = '')}>
  <fieldset>
    <legend>Familjer</legend>
    {#each familjer as f, i (f)}
      <div class="rad">
        <label>Namn <input bind:value={f.namn} /></label>
        <label>Andel <input class="andel" type="number" min="0" step="1" bind:value={f.andel} /></label>
        <button disabled={!f.id ? false : anvanda.has(`familj ${f.id}`)} onclick={() => familjer.splice(i, 1)}>Ta bort</button>
      </div>
    {/each}
    <button onclick={() => familjer.push({ id: '', namn: '', andel: 1 })}>Lägg till familj</button>
  </fieldset>

  <fieldset>
    <legend>Medlemmar</legend>
    {#each medlemmar as m, i (m)}
      <div class="rad">
        <label>Namn <input bind:value={m.namn} /></label>
        <label>Familj
          <select bind:value={m.familj}>{#each familjer.filter((f) => f.id) as f (f.id)}<option value={f.id}>{f.namn}</option>{/each}</select>
        </label>
        <button disabled={!m.id ? false : anvanda.has(`medlem ${m.id}`)} onclick={() => medlemmar.splice(i, 1)}>Ta bort</button>
      </div>
    {/each}
    <button onclick={() => medlemmar.push({ id: '', namn: '', familj: medlemmar.at(-1)?.familj ?? familjer[0]?.id ?? '' })}>Lägg till medlem</button>
    <p class="svag">Skriv namnen så som medlemmarna skriver dem i Kvitto, så känns de igen. En ny familj går att välja när den har sparats.</p>
  </fieldset>

  {#if kassa.data.installningar.medlemmar.length}
    <fieldset>
      <legend>Länk till Kvitto</legend>
      <p>Skicka länken till medlemmarna, så kan de välja sitt namn i en lista. Skicka den igen när medlemmarna har ändrats.</p>
      <div class="rad">
        <input class="lankfalt" readonly aria-label="Länk till Kvitto" value={lank} onfocus={(e) => e.currentTarget.select()} />
        <button onclick={kopieraLank}>Kopiera länken</button>
      </div>
      <p class="svag" role="status">{lankstatus}</p>
      <p class="svag">Namnen står i länken, så den som får den kan läsa dem. De skickas inte till webbplatsen. Bara sparade medlemmar är med.</p>
    </fieldset>
  {/if}

  <fieldset>
    <legend>Kategorier</legend>
    {#each kategorier as k, i (k)}
      <div class="rad">
        <label>Namn <input bind:value={k.namn} /></label>
        <button disabled={!k.id ? false : anvanda.has(`kategori ${k.id}`)} onclick={() => kategorier.splice(i, 1)}>Ta bort</button>
      </div>
    {/each}
    <button onclick={() => kategorier.push({ id: '', namn: '' })}>Lägg till kategori</button>
  </fieldset>

  <fieldset>
    <legend>Ingående saldo</legend>
    <div class="rad">
      <label>Vid början av dagen <input type="date" bind:value={datum} /></label>
      <label>Saldo, kr <input class="n" inputmode="decimal" bind:value={saldo} /></label>
    </div>
  </fieldset>

  <div class="rad">
    <button class="huvud" onclick={spara}>Spara inställningar</button>
    <button onclick={las}>Ångra ändringar</button>
  </div>
  {#if meddelande}<p class={["meddelande", { varning: fel }]} role="status">{meddelande}</p>{/if}
  <p class="svag">Månadsbelopp och bruksavgifter ändras under Planering. Det som används av en post eller planen går inte att ta bort.</p>
</div>

<style>
  .vy { max-width: 44rem; }
  .lankfalt { flex: 1 1 16rem; }
  .andel { width: 5rem; }
  fieldset .rad { margin-bottom: .5rem; }
  .meddelande { white-space: pre-line; }
</style>
