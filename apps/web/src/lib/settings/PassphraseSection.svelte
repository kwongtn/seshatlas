<script lang="ts">
  // Change the passphrase: the current one, the new one twice. The server revokes every other
  // session and rotates this one, so the new CSRF token comes back in the answer.
  import { isAppError, Passphrase } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call, session } from '../api/client.svelte.js';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import SettingsSection from './SettingsSection.svelte';

  let current = $state('');
  let next = $state('');
  let confirm = $state('');
  let submitted = $state(false);
  let busy = $state(false);
  let error = $state<unknown>(null);
  let wrong = $state(false);

  const errors = $derived({
    current: wrong
      ? t('settings.passphrase.wrong')
      : submitted && !current
        ? t('common.fieldError')
        : undefined,
    next:
      submitted && !Passphrase.safeParse(next).success
        ? t('setup.tooShort', { count: [...next].length })
        : undefined,
    confirm: submitted && confirm !== next ? t('setup.mismatch') : undefined,
  });

  async function save(form: HTMLFormElement) {
    submitted = true;
    wrong = false;
    error = null;
    if (errors.current || errors.next || errors.confirm) {
      await tick(); // aria-invalid is set when the DOM updates
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    busy = true;
    try {
      session.set(
        await call('POST /api/session/passphrase', { body: { current, passphrase: next } }),
      );
      current = next = confirm = '';
      submitted = false;
      toasts.show(t('settings.passphrase.changed'), { tone: 'success' });
    } catch (e) {
      if (isAppError(e) && e.code === 'AUTH_FAILED') {
        wrong = true;
        current = '';
        form.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')?.focus();
      } else error = e;
    } finally {
      busy = false;
    }
  }
</script>

<SettingsSection id="passphrase" title={t('settings.passphrase.title')} lead={t('settings.passphrase.lead')} onsave={save} {busy} {error}>
  <TextInput label={t('settings.passphrase.current')} type="password" autocomplete="current-password" bind:value={current} error={errors.current} maxlength={2048} />
  <TextInput label={t('settings.passphrase.new')} hint={t('setup.passphraseHint')} type="password" autocomplete="new-password" bind:value={next} error={errors.next} maxlength={512} />
  <TextInput label={t('setup.passphraseConfirm')} type="password" autocomplete="new-password" bind:value={confirm} error={errors.confirm} maxlength={512} />
</SettingsSection>
