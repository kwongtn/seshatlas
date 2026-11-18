<script lang="ts">
  // The page an invitation link opens (MU.2). The token came from the address-bar fragment, which is already cleared.
  // Choosing a username, a name and a passphrase creates the account and signs it in; any problem with the token itself
  // is one calm sentence, whatever the cause (the server says nothing more).
  import { AcceptInviteBody, isAppError } from '@seshatlas/core';
  import { onMount, tick } from 'svelte';
  import { call, session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Segmented from '../components/Segmented.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { i18n, loadArea, preferredUiLocale, t, type UiLocale } from '../i18n/index.svelte.js';
  import LinkPanel from './LinkPanel.svelte';
  import { passphraseProblems } from './link.js';
  import PassphraseFields from './PassphraseFields.svelte';

  interface Props {
    token: string;
    /** Leave the screen: after joining, or to carry on without the link. */
    ondone: () => void;
  }
  let { token, ondone }: Props = $props();

  let ready = $state(false);
  let username = $state('');
  let name = $state('');
  let passphrase = $state('');
  let confirm = $state('');
  let uiLocale = $state<UiLocale>(preferredUiLocale());
  let submitted = $state(false);
  let busy = $state(false);
  let invalid = $state(false);
  let usernameError = $state<string | undefined>(undefined);
  let failure = $state<unknown>(null);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const signedInElsewhere = $derived(session.state === 'logged_in');

  onMount(() => void loadArea('people').finally(() => (ready = true)));
  $effect(() => {
    i18n.locale = uiLocale;
  });

  const nameError = $derived(submitted && !name.trim() ? t('common.fieldError') : undefined);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    submitted = true;
    failure = null;
    usernameError = undefined;
    const p = passphraseProblems(passphrase, confirm);
    if (!username.trim() || !name.trim() || p.tooShort || p.mismatch) {
      await tick(); // aria-invalid is set when the DOM updates
      (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus();
      return;
    }
    const body = {
      token,
      username: username.trim(),
      display_name: name.trim(),
      passphrase,
      tz,
      ui_locale: uiLocale,
    };
    if (!AcceptInviteBody.safeParse(body).success) return;
    busy = true;
    try {
      await session.adopt(await call('POST /api/invites/accept', { body }));
      ondone();
    } catch (err) {
      if (isAppError(err) && err.code === 'INVITE_INVALID') invalid = true;
      else if (
        isAppError(err) &&
        (err.code === 'USERNAME_TAKEN' || err.code === 'USERNAME_INVALID')
      )
        usernameError = t(`error.${err.code}`);
      else failure = err;
    } finally {
      busy = false;
    }
  }
</script>

{#if !ready}
  <main id="main" aria-busy="true"></main>
{:else if invalid}
  <LinkPanel title={t('people.invalid.title')}>
    <Button variant="primary" onclick={ondone}>{t('people.invalid.back')}</Button>
  </LinkPanel>
{:else}
  <LinkPanel title={t('people.accept.title')} lead={t('people.accept.lead')}>
    <aside class="honest" aria-label={t('people.settings.title')}><p>{t('people.honest')}</p></aside>
    {#if signedInElsewhere}<p class="note" role="note">{t('people.accept.signedIn')}</p>{/if}
    <form class="stack" onsubmit={submit} novalidate>
      <Segmented
        label={t('locale.label')}
        options={[
          { value: 'en', label: t('locale.en') },
          { value: 'zh-CN', label: t('locale.zh-CN') },
          { value: 'zh-TW', label: t('locale.zh-TW') },
        ]}
        bind:value={uiLocale}
        size="sm"
      />
      <TextInput
        label={t('people.accept.username')}
        hint={t('error.USERNAME_INVALID')}
        error={usernameError ?? (submitted && !username.trim() ? t('common.fieldError') : undefined)}
        bind:value={username}
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        maxlength={64}
      />
      <TextInput
        label={t('people.accept.name')}
        hint={t('people.accept.nameHint')}
        error={nameError}
        bind:value={name}
        autocomplete="name"
        maxlength={100}
      />
      <PassphraseFields bind:passphrase bind:confirm {submitted} />
      {#if failure}<ErrorState error={failure} compact />{/if}
      <Button type="submit" variant="primary" size="lg" full loading={busy}>{t('people.accept.submit')}</Button>
    </form>
  </LinkPanel>
{/if}

<style>
  .honest,
  .note {
    padding: var(--sp-3) var(--sp-4);
    border-inline-start: 3px solid var(--c-accent);
    background: var(--c-paper);
    border-radius: 0 var(--r-md) var(--r-md) 0;
    font-size: var(--fs-sm);
  }
</style>
