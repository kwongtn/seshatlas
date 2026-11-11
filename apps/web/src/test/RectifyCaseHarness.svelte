<script lang="ts">
  // Test only: mounts a screen of a case with a case store in context, as the [id] layout does.
  import { type Component, untrack } from 'svelte';
  import { type CaseStore, provideCaseStore } from '#lib/rectify/case/store.svelte.js';

  let { store, screen: Screen }: { store: CaseStore; screen: Component } = $props();
  provideCaseStore(untrack(() => store));
</script>

<Screen />
