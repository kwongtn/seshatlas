<script lang="ts">
  import ReportBuilder from '#lib/professional/report/ReportBuilder.svelte';
  import { page } from '$app/state';

  const id = $derived(page.params.id ?? '');
</script>

{#key id}
  <ReportBuilder {id} />
{/key}
