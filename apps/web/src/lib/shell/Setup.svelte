<script lang="ts">
  import { isAppError, SetupBody } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call, session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Segmented from '../components/Segmented.svelte';
  import TextInput from '../components/TextInput.svelte';
  import TimeZoneField from '../components/TimeZoneField.svelte';
  import { firstRun } from '../help/firstRun.svelte.js';
  import { i18n, preferredUiLocale, t, type UiLocale } from '../i18n/index.svelte.js';
  import Brand from './Brand.svelte';

  let name = $state('');
  let passphrase = $state('');
  let confirm = $state('');
  let code = $state('');
  const needsCode = $derived(
    session.info?.state === 'needs_setup' && session.info.setup_code_required,
  );
  let tz = $state(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  let uiLocale = $state<UiLocale>(preferredUiLocale());
  let reveal = $state(false);
  let submitted = $state(false);
  let busy = $state(false);
  let failure = $state<unknown>(null);

  $effect(() => {
    i18n.locale = uiLocale;
  });

  const length = $derived([...passphrase].length);
  const words = $derived(passphrase.trim().split(/\s+/).filter(Boolean).length);
  const strength = $derived(
    length < 12
      ? null
      : length >= 20 || words >= 4
        ? 'good'
        : length >= 16 || words >= 3
          ? 'fair'
          : 'weak',
  );
  const errors = $derived({
    name: submitted && !name.trim() ? t('common.fieldError') : undefined,
    passphrase: submitted && length < 12 ? t('setup.tooShort', { count: length }) : undefined,
    confirm: submitted && confirm !== passphrase ? t('setup.mismatch') : undefined,
    code: submitted && needsCode && !code.trim() ? t('common.fieldError') : undefined,
  });
  let codeRejected = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    submitted = true;
    failure = null;
    codeRejected = false;
    if (errors.name || errors.passphrase || errors.confirm || errors.code) {
      await tick(); // aria-invalid is set when the DOM updates
      (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus();
      return;
    }
    const body = {
      name: name.trim(),
      passphrase,
      tz,
      ui_locale: uiLocale,
      ...(needsCode ? { setup_code: code.trim() } : {}),
    };
    if (!SetupBody.safeParse(body).success) return;
    busy = true;
    try {
      const next = await call('POST /api/setup', { body });
      firstRun.ask = true; // before the session opens, so the app never flashes between the form and the question
      await session.adopt(next);
    } catch (err) {
      if (isAppError(err) && err.code === 'SETUP_CODE_INVALID') codeRejected = true;
      else failure = err;
      if (isAppError(err) && err.code === 'SETUP_ALREADY_DONE') await session.refresh();
    } finally {
      busy = false;
    }
  }
</script>

<main class="gate" id="main">
  <div class="panel surface">
    <Brand size={36} />
    <h1>{t('setup.title')}</h1>
    <p class="lead">{t('setup.lead')}</p>

    <aside class="disclaimer" aria-labelledby="disc-h">
      <h2 id="disc-h">{t('disclaimer.title')}</h2>
      <p>{t('disclaimer.body')}</p>
    </aside>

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
      <TextInput label={t('setup.name')} hint={t('setup.nameHint')} error={errors.name} bind:value={name} autocomplete="name" maxlength={100} />
      <TextInput
        label={t('setup.passphrase')}
        hint={t('setup.passphraseHint')}
        error={errors.passphrase}
        bind:value={passphrase}
        type={reveal ? 'text' : 'password'}
        autocomplete="new-password"
        maxlength={512}
      >
        {#snippet aside()}
          <button type="button" class="link" aria-pressed={reveal} onclick={() => (reveal = !reveal)}>
            {reveal ? t('login.hide') : t('login.show')}
          </button>
        {/snippet}
      </TextInput>
      {#if strength}
        <p class="strength {strength}" aria-live="polite">
          <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
          {t(`setup.strength.${strength}`)}
        </p>
      {/if}
      <TextInput
        label={t('setup.passphraseConfirm')}
        error={errors.confirm}
        bind:value={confirm}
        type={reveal ? 'text' : 'password'}
        autocomplete="new-password"
        maxlength={512}
      />
      <TimeZoneField label={t('setup.tz')} hint={t('setup.tzHint')} bind:value={tz} />
      {#if needsCode}
        <TextInput
          label={t('setup.code')}
          hint={t('setup.codeHint')}
          error={codeRejected ? t('error.SETUP_CODE_INVALID') : errors.code}
          bind:value={code}
          autocomplete="one-time-code"
          spellcheck="false"
          maxlength={256}
        />
      {/if}
      {#if failure}<ErrorState error={failure} compact />{/if}
      <Button type="submit" variant="primary" size="lg" full loading={busy}>{t('setup.submit')}</Button>
    </form>
  </div>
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
    width: min(100%, 30rem);
    padding: var(--sp-6) var(--sp-5);
  }
  h1 {
    font-size: var(--fs-2xl);
  }
  .lead {
    color: var(--c-ink-muted);
  }
  .disclaimer {
    padding: var(--sp-3) var(--sp-4);
    border-inline-start: 3px solid var(--c-accent);
    background: var(--c-paper);
    border-radius: 0 var(--r-md) var(--r-md) 0;
    font-size: var(--fs-sm);
  }
  .disclaimer h2 {
    font-size: var(--fs-md);
    margin-bottom: var(--sp-1);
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
  .strength {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    margin-top: calc(-1 * var(--sp-2));
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .bars {
    display: inline-flex;
    gap: 3px;
  }
  .bars i {
    width: 22px;
    height: 4px;
    border-radius: 2px;
    background: var(--c-line);
  }
  .weak .bars i:nth-child(1),
  .fair .bars i:nth-child(-n + 2),
  .good .bars i {
    background: var(--c-accent);
  }
</style>
