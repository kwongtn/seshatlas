<script lang="ts">
  // Test only: mounts the run panel with the two stores of a case in context, as the [id] frame does.
  import { untrack } from 'svelte';
  import { type CaseStore, provideCaseStore } from '#lib/rectify/case/store.svelte.js';
  import RunPanel from '#lib/rectify/run/RunPanel.svelte';
  import { provideRunStore, type RunStore } from '#lib/rectify/run/run.svelte.js';

  let { cases, run }: { cases: CaseStore; run: RunStore } = $props();
  provideCaseStore(untrack(() => cases));
  provideRunStore(untrack(() => run));
</script>

<RunPanel />
