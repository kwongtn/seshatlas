<script lang="ts">
  import ChartPrint from '#lib/charts/ChartPrint.svelte';
  import { page } from '$app/state';

  const id = $derived(page.params.id ?? '');
</script>

{#key id}
  <ChartPrint {id} kind={page.url.searchParams.get('kind')} asOf={page.url.searchParams.get('as_of')} layout={page.url.searchParams.get('layout')} division={page.url.searchParams.get('division')} table={page.url.searchParams.get('table')} orientation={page.url.searchParams.get('orientation')} plate={page.url.searchParams.get('plate')} density={page.url.searchParams.get('density')} opts={page.url.searchParams.getAll('opt')} />
{/key}
