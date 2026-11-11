<script lang="ts">
  // The frame of one case (MRE.3 U0b, ADR-0109). The frame itself is `CaseFrame`; the key here builds it again when the address names
  // another case (the back button can go from one case straight to another), so a case never sees another case's stores.
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import CaseFrame from './CaseFrame.svelte';

  let { children }: { children: Snippet } = $props();
</script>

{#key page.params.id}
  <CaseFrame id={page.params.id ?? ''}>{@render children()}</CaseFrame>
{/key}
