<script lang="ts">
  import { foldUsername, isAppError } from '@seshatlas/core';
  import { logIn, session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import Brand from './Brand.svelte';

  // Two or more accounts can log in: ask who is coming. With one account the form is the passphrase alone.
  const askName = $derived(
    session.info?.state === 'logged_out' && session.info.username_required === true,
  );
  let username = $state('');
  let userInput = $state<HTMLInputElement>();
  let passphrase = $state('');
  let reveal = $state(false);
  let busy = $state(false);
  let message = $state<string | undefined>();
  let input = $state<HTMLInputElement>();

  $effect(() => (userInput ?? input)?.focus());

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const name = askName ? foldUsername(username) : '';
    if (askName && !name) return userInput?.focus();
    if (!passphrase) return;
    busy = true;
    message = undefined;
    try {
      await logIn(passphrase, name);
    } catch (err) {
      // One text for a wrong username and a wrong passphrase: it never says which.
      message =
        isAppError(err) && err.code === 'AUTH_FAILED'
          ? t(askName ? 'login.failedUsername' : 'login.failed')
          : errorMessage(err);
      passphrase = '';
      input?.focus();
    } finally {
      busy = false;
    }
  }
</script>

<main class="gate" id="main">
  <form class="panel surface" onsubmit={submit} novalidate>
    <Brand size={36} />
    <h1>{t('login.title')}</h1>
    <p class="lead">{askName ? t('login.leadUsername') : t('login.lead')}</p>
    {#if askName}
      <TextInput
        label={t('login.username')}
        bind:value={username}
        bind:element={userInput}
        autocomplete="username"
        autocapitalize="none"
        spellcheck={false}
        maxlength={64}
      />
    {/if}
    <TextInput
      label={t('login.passphrase')}
      bind:value={passphrase}
      bind:element={input}
      type={reveal ? 'text' : 'password'}
      autocomplete="current-password"
      error={message}
      maxlength={2048}
    >
      {#snippet aside()}
        <button type="button" class="link" aria-pressed={reveal} onclick={() => (reveal = !reveal)}>
          {reveal ? t('login.hide') : t('login.show')}
        </button>
      {/snippet}
    </TextInput>
    <Button type="submit" variant="primary" size="lg" full loading={busy}>{t('login.submit')}</Button>
  </form>
</main>

<style>
  .gate {
    display: grid;
    place-items: center;
    min-height: 100dvh;
    padding: var(--sp-6) var(--gutter);
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    width: min(100%, 26rem);
    padding: var(--sp-6) var(--sp-5);
  }
  .lead {
    color: var(--c-ink-muted);
    margin-top: calc(-1 * var(--sp-2));
  }
  .link {
    min-height: 32px;
    border: 0;
    background: none;
    color: var(--c-accent);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    font-size: var(--fs-sm);
  }
</style>
