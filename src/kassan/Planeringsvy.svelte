<script lang="ts">
  import { untrack } from 'svelte';
  import { tolkaBelopp } from '../core/belopp.ts';
  import { manaderMellan, manadPlus } from '../core/datum.ts';
  import { formateraKr, formateraOre, formateraProcent } from '../core/format.ts';
  import { manadsbelopp } from '../core/plan.ts';
  import { anvandUtkast, planera, type Utkast } from '../core/planera.ts';
  import type { Ore } from '../core/schema.ts';
  import { manadsnamn } from '../rapport/sammanhang.ts';
  import type { Kassa } from './kassa.svelte.ts';

  let { kassa, alternativ }: { kassa: Kassa; alternativ: number[] } = $props();

  const inst = $derived(kassa.data.installningar);
  const finnsPlan = $derived(inst.plan.length + inst.bruksavgifter.length > 0);
  /** Changes apply forward only. The first plan may start earlier, so that it can be entered at all. */
  const manader = $derived(manaderMellan(finnsPlan ? kassa.manad : manadPlus(kassa.manad, -24), manadPlus(kassa.manad, 24)));

  // svelte-ignore state_referenced_locally
  let from = $state(kassa.manad);
  // svelte-ignore state_referenced_locally
  let ar = $state(alternativ[0]!);
  let medlemmar = $state<Record<string, string>>({});
  let bruk = $state<Record<string, string>>({});
  let meddelande = $state('');

  /** Back to the plan as it applies in the chosen month. */
  function aterstall() {
    const text = (ore: Ore) => formateraOre(ore);
    medlemmar = Object.fromEntries(inst.medlemmar.map((m) => [m.id, text(manadsbelopp(inst.plan.filter((p) => p.medlem === m.id), from))]));
    bruk = Object.fromEntries(inst.familjer.map((f) => [f.id, text(manadsbelopp(inst.bruksavgifter.filter((b) => b.familj === f.id), from))]));
  }
  // An import can replace the plan while it is shown.
  $effect.pre(() => {
    void inst;
    untrack(aterstall);
  });

  const las = (falt: Record<string, string>) =>
    Object.fromEntries(Object.entries(falt).map(([id, v]) => [id, v.trim() ? tolkaBelopp(v) : 0]));
  const lasta = $derived({ medlemmar: las(medlemmar), bruksavgifter: las(bruk) });
  const ogiltig = (v: Ore | null | undefined) => v === null || (v !== undefined && v < 0);
  const giltigt = $derived(![...Object.values(lasta.medlemmar), ...Object.values(lasta.bruksavgifter)].some(ogiltig));
  const utkast = $derived<Utkast>({
    medlemmar: Object.fromEntries(Object.entries(lasta.medlemmar).map(([id, v]) => [id, v ?? 0])),
    bruksavgifter: Object.fromEntries(Object.entries(lasta.bruksavgifter).map(([id, v]) => [id, v ?? 0])),
  });
  const p = $derived(planera(kassa.data, ar, utkast, kassa.manad));

  async function spara() {
    try {
      await kassa.sparaInstallningar(anvandUtkast(inst, utkast, from));
      meddelande = `Planen gäller från ${manadsnamn(from)}.`;
    } catch (e) {
      meddelande = (e as Error).message;
    }
  }
</script>

<div class="kolumner" oninput={() => (meddelande = '')}>
  <section>
    <h2>Månadsbelopp</h2>
    <p class="svag">Prova dig fram. Inget ändras förrän du sparar.</p>
    {#each inst.familjer as familj (familj.id)}
      <fieldset>
        <legend>{familj.namn}</legend>
        {#each inst.medlemmar.filter((m) => m.familj === familj.id) as m (m.id)}
          <label class="belopp">{m.namn} <input class="n" inputmode="decimal" aria-invalid={ogiltig(lasta.medlemmar[m.id])} bind:value={medlemmar[m.id]} /></label>
        {/each}
        <label class="belopp bruk">
          <span>Bruksavgift<br /><span class="svag">Bruket {ar - 1} ÷ 12 var {formateraKr(p.brukManadForegaendeAr[familj.id] ?? 0)}</span></span>
          <input class="n" inputmode="decimal" aria-invalid={ogiltig(lasta.bruksavgifter[familj.id])} bind:value={bruk[familj.id]} />
        </label>
      </fieldset>
    {/each}
    {#if !inst.medlemmar.length}<p>Lägg först in medlemmarna under Inställningar.</p>{/if}
  </section>

  <section class="utfall" aria-live="polite">
    <h2>Utfall per år</h2>
    <label>Jämför med kostnaderna för <select bind:value={ar}>{#each alternativ as a (a)}<option value={a}>{a}</option>{/each}</select></label>
    <p class="stor"><strong>{formateraProcent(p.tackning.kvot)}</strong> täckning</p>
    <p>{formateraKr(p.tackning.avgifter)} i avgifter mot {formateraKr(p.tackning.kostnader)} i löpande kostnader som faller på alla.</p>
    {#if p.uppskattat}<p><span class="marke">uppskattad</span> {formateraKr(p.uppskattat)} av de löpande kostnaderna är uppskattningar.</p>{/if}
    <table>
      <thead><tr><th>Familj</th><th class="n">Plan</th><th class="n">Kostnadsandel</th><th class="n">Täckning</th></tr></thead>
      <tbody>
        {#each p.familjer as f (f.familj)}
          <tr>
            <th scope="row">{inst.familjer.find((x) => x.id === f.familj)?.namn}</th>
            <td class="n">{formateraKr(f.plan.total)}</td><td class="n">{formateraKr(f.kostnadsandel)}</td><td class="n">{formateraProcent(f.kvot)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p>Bruksavgifter {formateraKr(p.bruk.avgifter)} mot brukskostnader {formateraKr(p.bruk.kostnader)}.</p>
    <p>Bufferten växer med <strong>{formateraKr(p.buffertPerAr)}</strong> per år, före engångskostnader och skogsintäkter.</p>
    {#if p.saldo !== null}
      <p>Kassan har {formateraKr(p.saldo)}{#if p.buffertManader !== null}, vilket räcker till {p.buffertManader.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} månaders löpande kostnader{/if}.</p>
    {/if}
    <div class="rad">
      <label>Gäller från <select bind:value={from}>{#each manader as m (m)}<option value={m}>{manadsnamn(m)}</option>{/each}</select></label>
      <button class="huvud" disabled={!giltigt} onclick={spara}>Spara som plan</button>
      <button onclick={aterstall}>Återställ</button>
    </div>
    <p class="svag">Belopp som är planerade från den månaden eller senare ersätts.</p>
    {#if !giltigt}<p class="varning">Något belopp går inte att läsa.</p>{/if}
    {#if meddelande}<p role="status">{meddelande}</p>{/if}
  </section>
</div>

<style>
  .kolumner { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr)); gap: 2rem; align-items: start; }
  .utfall { position: sticky; top: 1rem; }
  .stor strong { font-size: 2rem; }
  fieldset { margin-bottom: 1rem; }
  .belopp { display: flex; justify-content: space-between; align-items: center; padding: .2rem 0; }
  .bruk { border-top: 1px solid var(--linje); margin-top: .4rem; padding-top: .5rem; }
  input[aria-invalid='true'] { border-color: var(--varning); }
</style>
