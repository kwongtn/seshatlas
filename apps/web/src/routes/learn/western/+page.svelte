<script lang="ts">
  // The Western lab of the learners' section (M8.5 L5). An UNLINKED route: no navigation entry, no palette or search entry; the
  // section shell, its menu and the sandbox / person flow belong to L8. The scene lives in the URL fragment, written on a stop.
  import WesternLabPage from '#lib/learn/western/WesternLabPage.svelte';
  import { replaceState } from '$app/navigation';

  const hash = location.hash;
  const writeFragment = (next: string) => replaceState(new URL(next, location.href), {});
</script>

<WesternLabPage {hash} {writeFragment} />
