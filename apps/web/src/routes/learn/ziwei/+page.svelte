<script lang="ts">
  // The 紫微 time stack of the learners' section (M8.5 L6a). An UNLINKED route: no navigation entry, no palette or search entry; the
  // section shell, its menu and the sandbox / person flow belong to L8. The scene lives in the URL fragment, written on a stop.

  import { viewerZone } from '#lib/learn/clock.js';
  import ZiweiLabPage from '#lib/learn/ziwei/ZiweiLabPage.svelte';
  import { replaceState } from '$app/navigation';

  const hash = location.hash;
  const writeFragment = (next: string) => replaceState(new URL(next, location.href), {});
</script>

<ZiweiLabPage {hash} {writeFragment} viewerZone={viewerZone()} />
