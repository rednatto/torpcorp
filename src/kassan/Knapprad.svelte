<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Post } from '../core/schema.ts';
  import type { Kassa } from './kassa.svelte.ts';

  /** Save, cancel and delete for one post. `spara` throws with the reason when it cannot save. */
  let { kassa, post, spara, stang, sparbar = true, etikett = 'Spara', children }: {
    kassa: Kassa;
    post: Post | null;
    spara: () => Promise<void>;
    stang: () => void;
    sparbar?: boolean;
    etikett?: string;
    children?: Snippet;
  } = $props();
  let fel = $state('');
  let arbetar = $state(false);

  async function gor(vad: () => Promise<void>) {
    fel = '';
    arbetar = true;
    try {
      await vad();
    } catch (e) {
      fel = (e as Error).message;
    } finally {
      arbetar = false;
    }
  }

  async function radera() {
    if (!confirm('Radera posten? Det går inte att ångra.')) return;
    await kassa.raderaPost(post!.id);
    stang();
  }
</script>

{#if fel}<p class="varning fel" role="alert">{fel}</p>{/if}
<div class="knappar">
  <button class="huvud" disabled={arbetar || !sparbar} onclick={() => gor(spara)}>{etikett}</button>
  {@render children?.()}
  <button disabled={arbetar} onclick={stang}>Avbryt</button>
  {#if post}<button class="sist" disabled={arbetar} onclick={() => gor(radera)}>Radera</button>{/if}
</div>

<style>
  .fel { white-space: pre-line; }
</style>
