<script lang="ts">
  // Every action on an account asks first and says exactly what will happen (MU.2). A reset link ends the dialog with the link,
  // shown once. Removing for good needs the admin's passphrase and the username typed again.
  import { isAppError, type Person, type ResetLink } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import CopyLink from './CopyLink.svelte';

  export type PersonAction = 'disable' | 'enable' | 'role' | 'reset' | 'remove';

  interface Props {
    open: boolean;
    person: Person | null;
    action: PersonAction | null;
    /** The account changed (or was removed): reload the list. */
    ondone: () => void;
  }
  let { open = $bindable(false), person, action, ondone }: Props = $props();

  let passphrase = $state('');
  let typed = $state('');
  let busy = $state(false);
  let failure = $state<unknown>(null);
  let wrong = $state(false);
  let link = $state<ResetLink | null>(null);

  const name = $derived(person?.display_name || person?.username || '');
  const toAdmin = $derived(person?.role !== 'admin');
  const needsPassphrase = $derived(action === 'role' || action === 'remove' || action === 'reset');
  const ready = $derived(
    (!needsPassphrase || passphrase.length > 0) &&
      (action !== 'remove' || typed.trim().toLowerCase() === (person?.username ?? '')),
  );

  $effect(() => {
    if (!open) {
      passphrase = '';
      typed = '';
      failure = null;
      wrong = false;
      link = null;
    }
  });

  async function confirm() {
    if (!person) return;
    const id = person.id;
    busy = true;
    failure = null;
    wrong = false;
    try {
      if (action === 'disable')
        await call('PATCH /api/people/:id', { params: { id }, body: { status: 'disabled' } });
      else if (action === 'enable')
        await call('PATCH /api/people/:id', { params: { id }, body: { status: 'active' } });
      else if (action === 'role')
        await call('PATCH /api/people/:id', {
          params: { id },
          body: { role: toAdmin ? 'admin' : 'member', passphrase },
        });
      else if (action === 'remove')
        await call('DELETE /api/people/:id', {
          params: { id },
          body: { passphrase, confirm: typed.trim() },
        });
      else if (action === 'reset') {
        link = await call('POST /api/people/:id/reset-link', {
          params: { id },
          body: { passphrase },
        });
        ondone();
        return;
      }
      open = false;
      ondone();
    } catch (e) {
      if (isAppError(e) && e.code === 'AUTH_FAILED') wrong = true;
      else failure = e;
    } finally {
      busy = false;
      passphrase = '';
    }
  }

  const title = $derived(
    !action
      ? ''
      : link
        ? t('people.reset.linkTitle', { name })
        : t(`people.${action}.title`, { name }),
  );
  const confirmLabel = $derived(action ? t(`people.${action}.confirm`) : '');
</script>

<Dialog bind:open {title} size="md">
  {#snippet children()}
    <div class="stack">
      {#if link}
        <CopyLink label={t('people.reset.linkLabel')} link={link.link} />
        <p>{t('people.reset.expires', { when: formatWhen(link.expires_at, settings.current?.tz ?? 'UTC') })}</p>
        <p class="warn" role="note">{t('people.reset.shownOnce', { name })}</p>
      {:else if action}
        <p>
          {#if action === 'role'}
            {t(toAdmin ? 'people.role.toAdmin' : 'people.role.toMember', { name })}
          {:else}
            {t(`people.${action}.body`, { name })}
          {/if}
        </p>
        {#if action === 'reset'}<p class="honest">{t('people.honest')}</p>{/if}
        {#if action === 'remove'}
          <TextInput
            label={t('people.remove.type', { username: person?.username ?? '' })}
            bind:value={typed}
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
          />
        {/if}
        {#if needsPassphrase}
          <TextInput
            label={t(action === 'role' ? 'people.role.passphrase' : 'people.remove.passphrase')}
            hint={action === 'role' ? t('people.role.passphraseHint') : undefined}
            error={wrong ? t('settings.passphrase.wrong') : undefined}
            bind:value={passphrase}
            type="password"
            autocomplete="current-password"
            maxlength={2048}
          />
        {/if}
        {#if failure}<ErrorState error={failure} compact />{/if}
      {/if}
    </div>
  {/snippet}
  {#snippet footer()}
    {#if link}
      <Button variant="primary" onclick={() => (open = false)}>{t('common.done')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      <Button
        variant={action === 'remove' || action === 'disable' ? 'danger' : 'primary'}
        loading={busy}
        disabled={!ready}
        onclick={confirm}
      >
        {confirmLabel}
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .honest {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .warn {
    padding: var(--sp-3);
    border-inline-start: 3px solid var(--c-warning);
    background: var(--c-warning-soft);
    border-radius: 0 var(--r-md) var(--r-md) 0;
    font-size: var(--fs-sm);
  }
</style>
