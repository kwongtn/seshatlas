<script lang="ts">
  // Component gallery for development. `import.meta.env.DEV` is replaced at build time, so the
  // gallery chunk is not part of a production build (the route only says it is not available there).
  const dev = import.meta.env.DEV;

  import type { Component } from 'svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';

  let Gallery = $state<Component | null>(null);
  if (dev) void import('#lib/design/Gallery.svelte').then((m) => (Gallery = m.default));
</script>

{#if Gallery}
  <Gallery />
{:else if !dev}
  <EmptyState title="Not available" />
{/if}
