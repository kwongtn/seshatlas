<script lang="ts">
  // Invite someone (MU.2): a role, the admin's own passphrase for an administrator, then the link, shown once.
  import { type InviteCreated, isAppError } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Segmented from '../components/Segmented.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import CopyLink from './CopyLink.svelte';

  interface Props {
    open: boolean;
    /** Called when the link was created, so the list of open invitations refreshes. */
    oncreated: () => void;
  }
  let { open = $bindable(false), oncreated }: Props = $props();

  let role = $state<'member' | 'admin'>('member');
  let passphrase = $state('');
  let busy = $state(false);
  let failure = $state<unknown>(null);
  let wrong = $state(false);
  let made = $state<InviteCreated | null>(null);
  const limit = $derived(isAppError(failure) && failure.code === 'INVITE_LIMIT_REACHED');

  $effect(() => {
    if (!open) {
      // Closing forgets the link and the passphrase: the link cannot be shown again.
      role = 'member';
      passphrase = '';
      failure = null;
      wrong = false;
      made = null;
    }
  });

  async function create() {
    busy = true;
    failure = null;
    wrong = false;
    try {
      made = await call('POST /api/people/invites', {
        body: role === 'admin' ? { role, passphrase } : { role },
      });
      passphrase = '';
      oncreated();
    } catch (e) {
      if (isAppError(e) && e.code === 'AUTH_FAILED') wrong = true;
      else failure = e;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog bind:open title={t('people.invite.title')} size="md">
  {#snippet children()}
    <div class="stack">
      {#if made}
        <CopyLink label={t('people.invite.linkLabel')} link={made.link} />
        <p>{t('people.invite.expires', { when: formatWhen(made.expires_at, settings.current?.tz ?? 'UTC') })}</p>
        <p class="warn" role="note">{t('people.invite.shownOnce')}</p>
      {:else}
        <p>{t('people.invite.lead')}</p>
        <Segmented
          label={t('people.invite.role')}
          options={[
            { value: 'member', label: t('people.invite.member') },
            { value: 'admin', label: t('people.invite.admin') },
          ]}
          bind:value={role}
        />
        <p class="hint">{role === 'admin' ? t('people.invite.roleHintAdmin') : t('people.invite.roleHintMember')}</p>
        {#if role === 'admin'}
          <TextInput
            label={t('people.invite.passphrase')}
            hint={t('people.invite.passphraseHint')}
            error={wrong ? t('settings.passphrase.wrong') : undefined}
            bind:value={passphrase}
            type="password"
            autocomplete="current-password"
            maxlength={2048}
          />
        {/if}
        <p class="honest">{t('people.honest')}</p>
        {#if failure}
          {#if limit}
            <p class="err" role="alert">{t('people.invite.tooMany')}</p>
          {:else}
            <ErrorState error={failure} compact />
          {/if}
        {/if}
      {/if}
    </div>
  {/snippet}
  {#snippet footer()}
    {#if made}
      <Button variant="primary" onclick={() => (open = false)}>{t('common.done')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      <Button variant="primary" loading={busy} disabled={role === 'admin' && !passphrase} onclick={create}>
        {t('people.invite.create')}
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .hint,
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
  .err {
    color: var(--c-danger);
  }
</style>
