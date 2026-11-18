<script lang="ts">
  // The page a reset link opens (MU.2): a new passphrase for the account the link was made for. The server ends every other session
  // and connected app of the account; this one starts signed in. Any problem with the token is one calm sentence.
  import { AcceptResetBody, isAppError } from '@seshatlas/core';
  import { onMount, tick } from 'svelte';
  import { call, session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { loadArea, t } from '../i18n/index.svelte.js';
  import LinkPanel from './LinkPanel.svelte';
  import { passphraseProblems } from './link.js';
  import PassphraseFields from './PassphraseFields.svelte';

  interface Props {
    token: string;
    ondone: () => void;
  }
  let { token, ondone }: Props = $props();

  let ready = $state(false);
  let passphrase = $state('');
  let confirm = $state('');
  let submitted = $state(false);
  let busy = $state(false);
  let invalid = $state(false);
  let failure = $state<unknown>(null);

  onMount(() => void loadArea('people').finally(() => (ready = true)));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    submitted = true;
    failure = null;
    const p = passphraseProblems(passphrase, confirm);
    if (p.tooShort || p.mismatch) {
      await tick();
      (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus();
      return;
    }
    const body = { token, passphrase };
    if (!AcceptResetBody.safeParse(body).success) return;
    busy = true;
    try {
      await session.adopt(await call('POST /api/reset/accept', { body }));
      ondone();
    } catch (err) {
      if (isAppError(err) && err.code === 'INVITE_INVALID') invalid = true;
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
  <LinkPanel title={t('people.reset.accept.title')} lead={t('people.reset.accept.lead')}>
    <form class="stack" onsubmit={submit} novalidate>
      <PassphraseFields bind:passphrase bind:confirm {submitted} />
      {#if failure}<ErrorState error={failure} compact />{/if}
      <Button type="submit" variant="primary" size="lg" full loading={busy}>{t('people.reset.accept.submit')}</Button>
    </form>
  </LinkPanel>
{/if}
