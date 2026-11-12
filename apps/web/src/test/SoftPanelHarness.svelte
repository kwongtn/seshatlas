<script lang="ts">
  // Test only: mounts the soft panel with a run store in context, as the [id] frame does for the Candidates screen.
  import type { CaseSettings, DeriveResult, QuestionPack } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { provideRunStore, type RunStore } from '#lib/rectify/run/run.svelte.js';
  import SoftPanel from '#lib/rectify/soft/SoftPanel.svelte';

  let {
    run,
    result,
    settings,
    pack,
  }: { run: RunStore; result: DeriveResult; settings: CaseSettings; pack: QuestionPack | null } =
    $props();
  provideRunStore(untrack(() => run));
</script>

<SoftPanel {result} {settings} {pack} />
