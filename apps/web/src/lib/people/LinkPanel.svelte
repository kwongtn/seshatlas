<script lang="ts">
  // The bare page the invitation and reset links open: brand, a title, the form. Same look as first-run setup.
  import type { Snippet } from 'svelte';
  import Brand from '../shell/Brand.svelte';

  interface Props {
    title: string;
    lead?: string | undefined;
    children: Snippet;
  }
  let { title, lead, children }: Props = $props();
</script>

<main class="gate" id="main">
  <div class="panel surface">
    <Brand size={36} />
    <h1>{title}</h1>
    {#if lead}<p class="lead">{lead}</p>{/if}
    {@render children()}
  </div>
</main>

<style>
  .gate {
    display: grid;
    place-items: center;
    min-height: 100dvh;
    padding: var(--sp-6) var(--gutter);
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    width: min(100%, 30rem);
    padding: var(--sp-6) var(--sp-5);
  }
  h1 {
    font-size: var(--fs-2xl);
  }
  .lead {
    color: var(--c-ink-muted);
  }
</style>
