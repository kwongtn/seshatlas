<script lang="ts">
  // Deleting one's own account (MU.5b, contract 3.14): says exactly what is erased and what stays (on PostgreSQL, also what the
  // database keeps: PurgeStorageNote, M11.5), asks for the passphrase and the username typed again. On success the server has
  // ended the session: the browser forgets this account and shows the login.
  import { isAppError } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call, session, usernameOf } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { clearOfflineData } from '../offline.js';
  import { toasts } from '../toast.svelte.js';
  import PurgeStorageNote from './PurgeStorageNote.svelte';

  let { open = $bindable(false) }: { open: boolean } = $props();

  let passphrase = $state('');
  let typed = $state('');
  let busy = $state(false);
  let failure = $state<unknown>(null);
  let wrong = $state(false);
  let mismatch = $state(false);

  const username = $derived(usernameOf() ?? '');
  const ready = $derived(
    passphrase.length > 0 && username !== '' && typed.trim().toLowerCase() === username,
  );

  $effect(() => {
    if (!open) {
      passphrase = '';
      typed = '';
      failure = null;
      wrong = false;
      mismatch = false;
    }
  });

  async function confirm() {
    busy = true;
    failure = null;
    wrong = false;
    mismatch = false;
    try {
      await call('DELETE /api/me', { body: { passphrase, confirm: typed.trim() } });
    } catch (e) {
      if (isAppError(e) && e.code === 'AUTH_FAILED') wrong = true;
      else if (isAppError(e) && e.code === 'PURGE_CONFIRMATION_MISMATCH') mismatch = true;
      else failure = e;
      busy = false;
      passphrase = '';
      return;
    }
    // The account is gone and the server ended this session: forget this device's copies, then the login shows.
    open = false;
    busy = false;
    passphrase = '';
    const done = t('account.delete.done');
    await tick();
    await clearOfflineData({ drafts: true });
    await session.refresh();
    toasts.show(done, { tone: 'success', timeout: 10_000 });
  }
</script>

<Dialog bind:open title={t('account.delete.dialogTitle')} size="md">
  {#snippet children()}
    <div class="stack">
      <p>{t('account.delete.erases')}</p>
      <ul>
        <li>{t('account.delete.listJournal')}</li>
        <li>{t('account.delete.listApps')}</li>
      </ul>
      <p><strong>{t('account.delete.cannot')}</strong></p>
      <section class="stays" aria-labelledby="account-stays">
        <h3 id="account-stays">{t('account.delete.staysTitle')}</h3>
        <ul>
          <li>{t('account.delete.stayBackups')}</li>
          <li>{t('account.delete.stayOperator')}</li>
          <li>{t('account.delete.stayShared')}</li>
        </ul>
      </section>
      <PurgeStorageNote index />
      <p class="meta">{t('account.delete.lastAdmin')}</p>
      <TextInput
        label={t('account.delete.type', { username })}
        error={mismatch ? t('account.delete.mismatch') : undefined}
        bind:value={typed}
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
      />
      <TextInput
        label={t('account.delete.passphrase')}
        error={wrong ? t('settings.passphrase.wrong') : undefined}
        bind:value={passphrase}
        type="password"
        autocomplete="current-password"
        maxlength={2048}
      />
      {#if failure}<ErrorState error={failure} compact />{/if}
    </div>
  {/snippet}
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
    <Button variant="danger" loading={busy} disabled={!ready} onclick={confirm}>
      {t('account.delete.confirm')}
    </Button>
  {/snippet}
</Dialog>

<style>
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
  }
  .stays {
    padding: var(--sp-3);
    border-inline-start: 3px solid var(--c-warning);
    background: var(--c-warning-soft);
    border-radius: 0 var(--r-md) var(--r-md) 0;
    font-size: var(--fs-sm);
  }
  .stays h3 {
    font-size: var(--fs-sm);
    margin-block-end: var(--sp-1);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
