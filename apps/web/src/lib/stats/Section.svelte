<script lang="ts">
  // One dashboard section: a heading, a one-line plain explanation and the sample size, always visible.
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    lead: string;
    /** "n = 120 cards": small numbers stay visible rather than hidden. */
    sample: string;
    children: Snippet;
  }
  let { title, lead, sample, children }: Props = $props();
  const uid = $props.id();
</script>

<section class="section surface" aria-labelledby="sec-{uid}">
  <header class="head">
    <h2 id="sec-{uid}">{title}</h2>
    <p class="lead">{lead}</p>
    <p class="meta sample">{sample}</p>
  </header>
  {@render children()}
</section>

<style>
  .section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding: var(--sp-5) var(--sp-4);
    min-inline-size: 0;
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding-block-end: var(--sp-3);
    border-block-end: 1px solid var(--c-line);
  }
  h2 {
    font-size: var(--fs-xl);
  }
  .lead {
    color: var(--c-ink-muted);
    max-inline-size: var(--measure);
  }
  .sample {
    font-variant-numeric: tabular-nums;
  }
  @media (min-width: 48rem) {
    .section {
      padding: var(--sp-6);
    }
  }
</style>
