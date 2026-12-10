<script lang="ts">
  // Delete a trashed case for good (MRE.3 U1b, route `POST /api/rectify/cases/:id/purge`): says what is removed (the case, its answers, its saved
  // versions, counted from the server), that a person's birth data is not touched, then asks for the case's short id before the button works.
  import { type CaseSummary, isAppError, shortId } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../../api/client.svelte.js';
  import Button from '../../components/Button.svelte';
  import Dialog from '../../components/Dialog.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { errorMessage } from '../../errors.js';
  import { t } from '../../i18n/index.svelte.js';
  import PurgeStorageNote from '../../settings/PurgeStorageNote.svelte';

  interface Props {
    open?: boolean;
    item: CaseSummary;
    /** Purged: the parent drops the case from its list. */
    ongone: () => void;
    /** CASE_NOT_DELETED: restored elsewhere in the meantime; the parent reloads. */
    onrestored: () => void;
    onclose?: () => void;
  }
  let { open = $bindable(true), item, ongone, onrestored, onclose }: Props = $props();

  const uid = $props.id();
  const closeId = `cpurge-close-${uid}`;
  const formId = `cpurge-form-${uid}`;
  const code = $derived(shortId(item.id));
  let typed = $state('');
  let versions = $state<number | null>(null);
  let countFailure = $state.raw<unknown>(null);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  /** The saved versions the server removed; set once the case is gone. */
  let removed = $state<number | null>(null);

  // The number of saved versions is read from the server: the newest revision number would overstate it once old ones are dropped.
  $effect(() => {
    call('GET /api/rectify/cases/:id/revisions', { params: { id: item.id } }).then(
      (r) => (versions = r.items.length),
      (e: unknown) => (countFailure = e),
    );
  });

  const ready = $derived(typed.trim().toLowerCase() === code && versions !== null);
  const notInTrash = $derived(
    isAppError(failure) && failure.errors.some((e) => e.code === 'CASE_NOT_DELETED'),
  );

  async function purge(e?: SubmitEvent) {
    e?.preventDefault();
    if (!ready || busy) return;
    busy = true;
    failure = null;
    try {
      const res = await call('POST /api/rectify/cases/:id/purge', {
        params: { id: item.id },
        body: { confirm: typed.trim() },
      });
      removed = res.purged.revisions;
      ongone();
    } catch (err) {
      failure = err;
      if (isAppError(err) && err.errors.some((x) => x.code === 'CASE_NOT_DELETED')) onrestored();
    } finally {
      busy = false;
    }
    await tick();
    (
      document.getElementById(closeId) ??
      document.querySelector<HTMLElement>(
        `#${formId} [aria-invalid="true"], #${formId} [role="alert"]`,
      )
    )?.focus();
  }
</script>

<Dialog bind:open title={t('rectify.start.purge.title')} size="lg" initialFocus="input" onclose={() => onclose?.()}>
  {#snippet children()}
    {#if removed !== null}
      <div aria-live="polite" class="stack">
        <p class="done">{t('rectify.start.purge.done')}</p>
        <p>{t('rectify.start.purge.doneVersions', { n: removed })}</p>
      </div>
    {:else}
      <form id={formId} class="stack" novalidate onsubmit={purge}>
        <p class="which serif">{item.title}</p>
        <p>{t('rectify.start.purge.lead')}</p>

        <section class="removed" aria-labelledby="cpurge-removed-{uid}" aria-live="polite">
          <h3 id="cpurge-removed-{uid}">{t('rectify.start.purge.removesTitle')}</h3>
          <ul>
            <li>{t('rectify.start.purge.removesCase')}</li>
            <li>{t('rectify.start.purge.removesAnswers', { n: item.answer_count })}</li>
            {#if versions !== null}
              <li>{t('rectify.start.purge.removesVersions', { n: versions })}</li>
            {/if}
          </ul>
          {#if countFailure}
            <p class="error" role="alert">{errorMessage(countFailure)}</p>
          {:else if versions === null}
            <p class="meta">{t('rectify.start.purge.counting')}</p>
          {/if}
        </section>

        <p>{t('rectify.start.purge.kept')}</p>
        {#if item.status === 'adopted'}
          <p class="warning">{t('rectify.start.purge.adoptedNote')}</p>
        {/if}

        <PurgeStorageNote />

        <p class="code-line">{t('rectify.start.purge.codeLead')} <code>{code}</code></p>
        <TextInput
          label={t('rectify.start.purge.input')}
          bind:value={typed}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          class="control mono"
        />
        {#if failure}
          <p class="error" role="alert" tabindex="-1">
            {notInTrash ? t('rectify.start.purge.notDeleted') : errorMessage(failure)}
          </p>
        {/if}
      </form>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if removed !== null || notInTrash}
      <Button id={closeId} variant="primary" onclick={() => (open = false)}>{t('common.close')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      <Button type="submit" form={formId} variant="danger" icon="trash" disabled={!ready} loading={busy}>
        {t('rectify.start.purge.confirm')}
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .which {
    margin: 0;
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }
  p {
    margin: 0;
  }
  h3 {
    font-size: var(--fs-md);
  }
  .removed {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .removed ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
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
  .warning {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
