<script lang="ts">
  import PendingQueue from '#lib/mcp/PendingQueue.svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const client = $derived(page.url.searchParams.get('client'));
  const reading = $derived(page.url.searchParams.get('reading'));
  const tab = $derived(page.url.searchParams.get('tab') === 'requests' ? 'requests' : 'proposals');

  // The open list is in the address, so the badge and the banner can link straight to the requests.
  function choose(id: 'proposals' | 'requests') {
    const q = new URLSearchParams(page.url.search);
    if (id === 'requests') q.set('tab', 'requests');
    else q.delete('tab');
    const qs = q.toString();
    void goto(`${resolve('/pending')}${qs ? `?${qs}` : ''}`, { replace: true, reset: false });
  }
</script>

{#key `${client}|${reading}`}
  <PendingQueue {client} {reading} {tab} ontab={choose} />
{/key}
