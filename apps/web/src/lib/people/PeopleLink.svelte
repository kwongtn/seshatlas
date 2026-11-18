<script lang="ts">
  // The People entry in Settings (MU.2): only for an administrator, and only once this server takes more than one person or
  // already has them. A one-person diary sees nothing and loses nothing.
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { call, isAdmin } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import { loadArea, t } from '../i18n/index.svelte.js';
  import SettingsSection from '../settings/SettingsSection.svelte';

  let shown = $state(false);

  onMount(() => {
    if (!isAdmin()) return;
    void Promise.all([call('GET /api/people'), loadArea('people')]).then(
      ([list]) => (shown = list.max_users > 1 || list.items.length > 1),
      () => {}, // offline or refused: the section simply is not there
    );
  });
</script>

{#if shown}
  <SettingsSection id="people" title={t('people.settings.title')} lead={t('people.settings.lead')}>
    <div class="cluster">
      <Button href={resolve('/settings/people')} icon="users" iconEnd="chevron-right">{t('people.settings.open')}</Button>
    </div>
  </SettingsSection>
{/if}
