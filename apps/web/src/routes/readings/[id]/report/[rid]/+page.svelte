<script lang="ts">
  import ReportPrint from '#lib/professional/report/ReportPrint.svelte';
  import { page } from '$app/state';

  const id = $derived(page.params.id ?? '');
  const rid = $derived(page.params.rid ?? '');
</script>

{#key rid}
  <ReportPrint readingId={id} reportId={rid} />
{/key}
