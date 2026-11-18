<script lang="ts">
  import Button from '#lib/components/Button.svelte';
  import Page from '#lib/components/Page.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import PeopleScreen from '#lib/people/PeopleScreen.svelte';
  import { resolve } from '$app/paths';
</script>

<Page title={t('people.title')} lead={t('people.lead')}>
  {#snippet actions()}
    <Button href={resolve('/settings')} variant="ghost" icon="chevron-left">{t('settings.title')}</Button>
  {/snippet}
  <PeopleScreen />
</Page>
