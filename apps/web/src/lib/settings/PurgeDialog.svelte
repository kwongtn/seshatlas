<script lang="ts">
  // Delete forever (SPEC §8.3): typed confirmation with the reading's short id, then what was removed.
  import { isAppError, type ReadingSummary, shortId } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import PurgeStorageNote from './PurgeStorageNote.svelte';

  interface Props {
    open: boolean;
    reading: ReadingSummary;
    title: string;
    /** The reading is gone from the trash: purged, or restored elsewhere (READING_NOT_DELETED). */
    ongone: (id: string) => void;
    onclose: () => void;
  }
  let { open = $bindable(), reading, title, ongone, onclose }: Props = $props();

  type Purged = {
    revisions: number;
    interpretations: number;
    predictions: number;
    followups: number;
    attachments: number;
  };
  const uid = $props.id();
  const closeId = `purge-close-${uid}`;
  const formId = `purge-form-${uid}`;
  const code = $derived(shortId(reading.id));
  let typed = $state('');
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let purged = $state.raw<Purged | null>(null);

  const matches = $derived(typed.trim().toLowerCase() === code);
  const failureCode = $derived(isAppError(failure) ? failure.code : undefined);
  const inputError = $derived(
    failureCode === 'PURGE_CONFIRMATION_MISMATCH' ? t('settings.purge.mismatch') : undefined,
  );
  const COUNTS = [
    'revisions',
    'interpretations',
    'predictions',
    'followups',
    'attachments',
  ] as const;

  async function purge(e?: SubmitEvent) {
    e?.preventDefault();
    if (!matches || busy) return;
    busy = true;
    failure = null;
    try {
      const res = await call('POST /api/readings/:id/purge', {
        params: { id: reading.id },
        body: { confirm: typed.trim() },
      });
      purged = res.purged;
      ongone(reading.id);
    } catch (err) {
      failure = err;
      if (isAppError(err) && err.code === 'READING_NOT_DELETED') ongone(reading.id);
    } finally {
      busy = false;
    }
    // The confirm button is gone once the outcome shows, so Close takes focus; a mismatch goes to the field.
    await tick();
    (
      document.getElementById(closeId) ??
      document.querySelector<HTMLElement>(`#${formId} [aria-invalid="true"]`)
    )?.focus();
  }
</script>

<Dialog bind:open title={t('settings.purge.title')} {onclose} initialFocus="input">
  {#snippet children()}
    {#if purged}
      <div aria-live="polite">
        <p class="done">{t('settings.purge.done', { title })}</p>
        <ul class="counts">
          {#each COUNTS as key (key)}
            <li>{t(`settings.purge.count.${key}`, { count: purged[key] })}</li>
          {/each}
        </ul>
      </div>
    {:else}
      <form id={formId} class="stack" novalidate onsubmit={purge}>
        <p class="which serif">{title}</p>
        <p>{t('settings.purge.body')}</p>
        <p>{t('settings.purge.tombstone')}</p>
        <PurgeStorageNote index />
        <p class="code-line">{t('settings.purge.codeLead')} <code>{code}</code></p>
        <TextInput
          label={t('settings.purge.input')}
          bind:value={typed}
          error={inputError}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          class="control mono"
        />
        {#if failure && failureCode !== 'PURGE_CONFIRMATION_MISMATCH'}
          <p class="error" role="alert">
            {failureCode === 'READING_NOT_DELETED' ? t('settings.purge.notDeleted') : errorMessage(failure)}
          </p>
        {/if}
      </form>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if purged || failureCode === 'READING_NOT_DELETED'}
      <Button id={closeId} variant="primary" onclick={() => (open = false)}>{t('common.close')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      <Button type="submit" form={formId} variant="danger" icon="trash" disabled={!matches} loading={busy}>
        {t('settings.purge.confirm')}
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .which {
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }
  .code-line code {
    padding: 0.1em 0.4em;
    border-radius: var(--r-sm);
    background: var(--c-paper-sunken);
    font-family: var(--font-mono);
    font-size: var(--fs-md);
    letter-spacing: 0.04em;
  }
  .stack :global(.mono) {
    font-family: var(--font-mono);
  }
  .done {
    font-weight: var(--fw-medium);
  }
  .counts {
    margin: var(--sp-2) 0 0;
    padding-inline-start: var(--sp-5);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
