<script lang="ts">
  import Consent from '#lib/mcp/Consent.svelte';
  import { page } from '$app/state';

  // The server redirects here from /oauth/authorize. The login gate is the app's own: a logged-out person
  // logs in on this very address and lands back on the request.
  const requestId = $derived(page.url.searchParams.get('request') ?? '');
</script>

{#key requestId}
  <Consent {requestId} />
{/key}
