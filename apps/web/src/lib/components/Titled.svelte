<script lang="ts">
  // A heading with an (i) beside it. The (i) sits next to the heading element, never inside it, so the heading's name
  // (and the name of a region it labels) stays the heading text (ADR-0080).
  import type { Snippet } from 'svelte';
  import Hint from '../help/Hint.svelte';

  let {
    term,
    subject,
    children,
  }: { term: string; subject?: 'cards' | 'chart' | undefined; children: Snippet } = $props();
</script>

<div class="titled">
  {@render children()}
  <Hint {term} {subject} />
</div>

<style>
  .titled {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--sp-1);
    margin-bottom: var(--sp-3);
  }
  /* Twice the class, so that a page's own heading margin does not add to the wrapper's. */
  .titled.titled :global(:is(h1, h2, h3, h4)) {
    margin: 0;
  }
</style>
