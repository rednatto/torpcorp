<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  let { rubrik, bred = false, mellan = false, stang, children }: { rubrik: string; bred?: boolean; mellan?: boolean; stang: () => void; children: Snippet } = $props();
  let dialog: HTMLDialogElement;
  let andrad = false;

  onMount(() => {
    dialog.showModal();
    dialog.querySelector<HTMLElement>('input, select')?.focus();
  });

  function avbryt(e: Event) {
    e.preventDefault();
    if (!andrad || confirm('Stänga utan att spara?')) stang();
  }
</script>

<dialog bind:this={dialog} class={{ bred, mellan }} oncancel={avbryt} oninput={() => (andrad = true)} aria-label={rubrik}>
  <h2>{rubrik}</h2>
  {@render children()}
</dialog>

<style>
  .mellan { width: min(54rem, calc(100vw - 2rem)); }
  .bred { width: calc(100vw - 2rem); max-width: 90rem; }
  .bred[open] { display: flex; flex-direction: column; }
</style>
