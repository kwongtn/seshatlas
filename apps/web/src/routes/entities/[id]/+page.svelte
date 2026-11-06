<script lang="ts">
  import EntityDetail from '#lib/entities/EntityDetail.svelte';
  import { page } from '$app/state';

  const id = $derived(page.params.id ?? '');
</script>

{#key id}
  <EntityDetail {id} />
{/key}
