<script lang="ts">
  // Test host for MentionText and MentionChips: binds the text and the mentions and shows both.
  import { untrack } from 'svelte';
  import MentionChips from '../lib/mentions/MentionChips.svelte';
  import MentionText from '../lib/mentions/MentionText.svelte';

  let { text = '', mentions = [] }: { text?: string; mentions?: string[] } = $props();
  let value = $state(untrack(() => text));
  let ids = $state<string[]>(untrack(() => mentions));
</script>

<MentionText label="The question you asked" bind:value bind:mentions={ids} rows={2} />
<MentionChips bind:mentions={ids} texts={[value]} />
<output data-testid="mentions">{ids.join(',')}</output>
