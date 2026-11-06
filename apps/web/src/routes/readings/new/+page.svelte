<script lang="ts">
  import { t } from '#lib/i18n/index.svelte.js';
  import ReadingWizard from '#lib/reading/ReadingWizard.svelte';
  import { page } from '$app/state';

  const kind = $derived(
    page.url.searchParams.get('kind') === 'daily_draw' ? 'daily_draw' : 'reading',
  );
</script>

<svelte:head><title>{kind === 'daily_draw' ? t('wizard.dailyTitle') : t('wizard.newTitle')} · Seshatlas</title></svelte:head>

{#key kind}
  <ReadingWizard mode="new" {kind} />
{/key}
