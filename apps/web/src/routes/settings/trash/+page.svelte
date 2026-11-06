<script lang="ts">
  import Button from '#lib/components/Button.svelte';
  import Page from '#lib/components/Page.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import Trash from '#lib/settings/Trash.svelte';
  import { resolve } from '$app/paths';
</script>

<Page title={t('settings.trash.title')} lead={t('settings.trash.lead')}>
  {#snippet actions()}
    <Button href={resolve('/settings')} variant="ghost" icon="chevron-left">{t('settings.title')}</Button>
  {/snippet}
  <Trash />
</Page>

