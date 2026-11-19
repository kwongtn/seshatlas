<script lang="ts">
  // Settings > Account (MU.5b): download my data, delete my account. Only where more than one account can exist: a member always
  // has this; an administrator sees it once the server takes (or already has) more than one person, as the People entry does.
  // A one-person diary sees nothing and loses nothing.
  import { onMount } from 'svelte';
  import { apiUrl, call, isAdmin, session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import { loadArea, t } from '../i18n/index.svelte.js';
  import DeleteAccountDialog from './DeleteAccountDialog.svelte';
  import SettingsSection from './SettingsSection.svelte';

  let shown = $state(false);
  let deleting = $state(false);

  onMount(() => {
    if (session.user === null) return;
    const wanted = isAdmin()
      ? call('GET /api/people').then((list) => list.max_users > 1 || list.items.length > 1)
      : Promise.resolve(true);
    void Promise.all([wanted, loadArea('account')]).then(
      ([yes]) => (shown = yes),
      () => {}, // offline or refused: the section simply is not there
    );
  });
</script>

{#if shown}
  <SettingsSection id="account" title={t('account.title')} lead={t('account.lead')}>
    <div class="part stack">
      <h3>{t('account.export.title')}</h3>
      <p>{t('account.export.body')}</p>
      <p class="meta">{t('account.export.size')}</p>
      <div class="cluster">
        <Button href={apiUrl('GET /api/me/export')} download icon="download">{t('account.export.button')}</Button>
      </div>
    </div>
    <div class="part stack">
      <h3>{t('account.delete.title')}</h3>
      <p>{t('account.delete.lead')}</p>
      <div class="cluster">
        <Button variant="danger" icon="trash" onclick={() => (deleting = true)}>{t('account.delete.open')}</Button>
      </div>
    </div>
    <DeleteAccountDialog bind:open={deleting} />
  </SettingsSection>
{/if}

<style>
  .part + .part {
    padding-top: var(--sp-4);
    border-top: 1px solid var(--c-line);
  }
  h3 {
    font-size: var(--fs-md);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
