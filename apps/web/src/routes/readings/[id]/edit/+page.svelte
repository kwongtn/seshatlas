<script lang="ts">
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import ReadingWizard from '#lib/reading/ReadingWizard.svelte';
  import { page } from '$app/state';

  const detail = resource((signal) =>
    call('GET /api/readings/:id', { params: { id: page.params.id ?? '' }, signal }),
  );
</script>

<svelte:head><title>{t('wizard.editTitle')} · Seshatlas</title></svelte:head>

{#if detail.error}
  <div class="pad"><ErrorState error={detail.error} onretry={detail.retry} /></div>
{:else if !detail.data}
  <div class="pad"><Skeleton height="20rem" /></div>
{:else}
  {#key detail.data.reading.id}
    <ReadingWizard mode="edit" existing={detail.data} />
  {/key}
{/if}

<style>
  .pad {
    padding: var(--sp-5) var(--gutter);
  }
</style>
