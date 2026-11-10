<script lang="ts">
  // The 八字 time stack of the learners' section (M8.5 L6b). An UNLINKED route: no navigation entry, no palette or search entry; the
  // section shell, its menu and the sandbox / person flow belong to L8. The scene lives in the URL fragment, written on a stop.

  import BaziLabPage from '#lib/learn/bazi/BaziLabPage.svelte';
  import { viewerZone } from '#lib/learn/clock.js';
  import { replaceState } from '$app/navigation';

  const hash = location.hash;
  const writeFragment = (next: string) => replaceState(new URL(next, location.href), {});
</script>

<BaziLabPage {hash} {writeFragment} viewerZone={viewerZone()} />
