<script lang="ts">
  import Button from '#lib/components/Button.svelte';
  import Page from '#lib/components/Page.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import Packs from '#lib/settings/Packs.svelte';
  import { resolve } from '$app/paths';
</script>

<Page title={t('settings.packs.title')} lead={t('settings.packs.lead')}>
  {#snippet actions()}
    <Button href={resolve('/settings')} variant="ghost" icon="chevron-left">{t('settings.title')}</Button>
  {/snippet}
  <div class="stack sections">
    <Packs />
  </div>
</Page>

<style>
  .sections {
    --stack-gap: var(--sp-5);
  }
</style>
