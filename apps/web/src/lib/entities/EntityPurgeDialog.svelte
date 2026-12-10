<script lang="ts">
  // Delete forever (ADR-0017, ADR-0024): what happens to the readings where this person is the querent
  // or reader (a placeholder or "anonymous", chosen here), the optional rewrite of your own text, the
  // counts the server will produce (dry run), the typed confirmation, then what was done.
  import {
    type EntityPurgePreview,
    type EntityPurgeResult,
    isAppError,
    shortId,
  } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage } from '../errors.js';
  import { loadArea, t } from '../i18n/index.svelte.js';
  import { clearOfflineData } from '../offline.js';
  import PurgeStorageNote from '../settings/PurgeStorageNote.svelte';
  import ChoiceList from './ChoiceList.svelte';

  interface Props {
    open: boolean;
    id: string;
    name: string;
    /** Purged: the parent leaves the page when the dialog closes. */
    ongone: () => void;
    /** ENTITY_NOT_DELETED: restored elsewhere; the parent reloads. */
    onrestored: () => void;
    onclose?: () => void;
    /** M9: the person is a client. The dialog then always says what happens to the client's reports and to a session's text. */
    client?: boolean;
  }
  let {
    open = $bindable(),
    id,
    name,
    ongone,
    onrestored,
    onclose,
    client = false,
  }: Props = $props();
  // The words about reports are in the Professional reports area (M9 W3); the person's page does not load it with its route.
  void loadArea('professionalReport').catch(() => {});

  type Choice = '' | 'placeholder' | 'anonymous';
  const uid = $props.id();
  const closeId = `epurge-close-${uid}`;
  const formId = `epurge-form-${uid}`;
  const code = $derived(shortId(id));
  let typed = $state('');
  let choice = $state<Choice>('');
  // Mentions are on by default (they only touch what points at the person); plain names are not.
  let mentions = $state(true);
  let plainNames = $state(false);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let result = $state.raw<EntityPurgeResult | null>(null);
  let preview = $state.raw<EntityPurgePreview | null>(null);
  let previewFailure = $state.raw<unknown>(null);
  let counting = $state(false);
  let latest = 0;

  // The dry run follows the two options, so "this will change N readings" is always what is selected.
  $effect(() => {
    if (!open || result) return;
    const scrub = { mentions, plain_names: plainNames };
    const mine = ++latest;
    counting = true;
    call('POST /api/entities/:id/purge-preview', { params: { id }, body: { scrub } })
      .then(
        (res) => {
          if (mine !== latest) return;
          preview = res;
          previewFailure = null;
        },
        (err: unknown) => {
          if (mine !== latest) return;
          previewFailure = err;
          if (isAppError(err) && err.code === 'ENTITY_NOT_DELETED') onrestored();
        },
      )
      .finally(() => {
        if (mine === latest) counting = false;
      });
  });

  const changes = $derived(preview?.changes);
  const casesDetached = $derived(preview?.removed.cases_detached ?? 0);
  // M9: a client's reports go with it whatever the rewrite choice; a session's text follows the rewrite choice (docs/handoffs/m9-B3-status.md).
  const reportCount = $derived(preview?.removed.reports ?? 0);
  const clientNotes = $derived(client || reportCount > 0);
  // With nothing to replace there is nothing to choose; the API still wants the field.
  const needsChoice = $derived(!!changes && changes.as_querent + changes.as_reader > 0);
  const replaceWith = $derived<'placeholder' | 'anonymous' | null>(
    needsChoice ? (choice === '' ? null : choice) : 'anonymous',
  );
  const matches = $derived(typed.trim().toLowerCase() === code);
  const ready = $derived(matches && !!preview && !counting && replaceWith !== null);
  const failureCode = $derived(isAppError(failure) ? failure.code : undefined);
  const inputError = $derived(
    failureCode === 'PURGE_CONFIRMATION_MISMATCH' ? t('entities.purge.mismatch') : undefined,
  );
  const rewrites = $derived(mentions || plainNames);

  async function purge(e?: SubmitEvent) {
    e?.preventDefault();
    if (!ready || busy || !replaceWith) return;
    busy = true;
    failure = null;
    try {
      result = await call('POST /api/entities/:id/purge', {
        params: { id },
        body: {
          confirm: typed.trim(),
          replace_with: replaceWith,
          scrub: { mentions, plain_names: plainNames },
        },
      });
      // The service worker may hold the old answers (readings, entry pages); forget them on this device.
      void clearOfflineData();
      ongone();
    } catch (err) {
      failure = err;
      if (isAppError(err) && err.code === 'ENTITY_NOT_DELETED') onrestored();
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

  const COUNTS = ['stories', 'links', 'consent_records', 'snapshots'] as const;
</script>

<Dialog
  bind:open
  title={t('entities.purge.title')}
  size="lg"
  onclose={() => onclose?.()}
  initialFocus="input"
>
  {#snippet children()}
    {#if result}
      {@const c = result.changed}
      <div aria-live="polite" class="stack">
        <p class="done">{t('entities.purge.done', { name })}</p>
        {#if c.as_querent + c.as_reader > 0}
          <p>{t('entities.purge.doneReplaced', { label: result.replaced_with })}</p>
        {/if}
        <ul class="counts">
          {#each COUNTS as key (key)}
            <li>{t(`entities.purge.count.${key}`, { count: result.purged[key] })}</li>
          {/each}
          <li>{t('entities.purge.count.readings_unlinked', { count: result.purged.readings_unlinked })}</li>
          {#if rewrites}
            <li>{t('entities.purge.count.rewrittenReadings', { count: c.readings })}</li>
            <li>{t('entities.purge.count.rewrittenRevisions', { count: c.revisions })}</li>
          {/if}
        </ul>
        {#if (result.purged.reports ?? 0) > 0}
          <p>{t('professionalReport.purge.done.reports', { count: result.purged.reports ?? 0 })}</p>
        {/if}
        <p class="meta">{t('entities.purge.doneKept')}</p>
      </div>
    {:else}
      <form id={formId} class="stack" novalidate onsubmit={purge}>
        <p class="which serif">{name}</p>
        <p>{t('entities.purge.body')}</p>

        <section class="preview" aria-labelledby="epurge-preview-{uid}" aria-live="polite">
          <h3 id="epurge-preview-{uid}">{t('entities.purge.previewTitle')}</h3>
          {#if previewFailure && failureCode === undefined}
            <p class="error" role="alert">{errorMessage(previewFailure)}</p>
          {:else if !changes}
            <p class="meta">{t('entities.purge.counting')}</p>
          {:else}
            <p class="lead" class:stale={counting}>
              {t('entities.purge.willChange', { readings: changes.readings, revisions: changes.revisions })}
            </p>
            <ul class="counts">
              {#if changes.as_querent}<li>{t('entities.purge.asQuerent', { count: changes.as_querent })}</li>{/if}
              {#if changes.as_reader}<li>{t('entities.purge.asReader', { count: changes.as_reader })}</li>{/if}
              {#if changes.mentioned_in}<li>{t('entities.purge.mentionedIn', { count: changes.mentioned_in })}</li>{/if}
              {#if changes.interpretations}<li>{t('entities.purge.interpretations', { count: changes.interpretations })}</li>{/if}
              {#if changes.predictions + changes.followups}
                <li>{t('entities.purge.notesAfter', { count: changes.predictions + changes.followups })}</li>
              {/if}
              {#if changes.other_entities}
                <li>{t('entities.purge.otherEntries', { count: changes.other_entities, stories: changes.stories })}</li>
              {/if}
              {#if changes.captions}<li>{t('entities.purge.captions', { count: changes.captions })}</li>{/if}
              {#if casesDetached}
                <li>
                  {t('entities.purge.cases', { count: casesDetached })}
                  {#if rewrites}{t('entities.purge.casesScrub')}{/if}
                </li>
              {/if}
            </ul>
            {#if changes.skipped_terms}
              <p class="meta">{t('entities.purge.skipped', { count: changes.skipped_terms })}</p>
            {/if}
            {#if clientNotes}
              <div class="client-notes">
                <p>{t('professionalReport.purge.reports', { count: reportCount })}</p>
                <p class="meta">{t('professionalReport.purge.sessions')}</p>
              </div>
            {/if}
          {/if}
        </section>

        {#if needsChoice}
          <ChoiceList
            label={t('entities.purge.replaceLegend', { name })}
            options={[
              {
                value: 'placeholder',
                label: t('entities.purge.placeholder', { code: preview?.placeholder ?? '' }),
                description: t('entities.purge.placeholderHint', { name }),
              },
              {
                value: 'anonymous',
                label: t('entities.purge.anonymous'),
                description: t('entities.purge.anonymousHint'),
              },
            ]}
            hint={choice === '' ? t('entities.purge.replaceRequired') : undefined}
            bind:value={choice}
          />
        {:else if changes}
          <p class="meta">{t('entities.purge.noReplace', { name })}</p>
        {/if}

        <fieldset class="scrub">
          <legend>{t('entities.purge.scrubLegend')}</legend>
          <div class="check">
            <input id="epurge-m-{uid}" type="checkbox" aria-describedby="epurge-m-{uid}-d" bind:checked={mentions} />
            <label for="epurge-m-{uid}">{t('entities.purge.scrubMentions', { name })}</label>
            <p id="epurge-m-{uid}-d" class="desc">{t('entities.purge.scrubMentionsHint')}</p>
          </div>
          <div class="check">
            <input id="epurge-p-{uid}" type="checkbox" aria-describedby="epurge-p-{uid}-d" bind:checked={plainNames} />
            <label for="epurge-p-{uid}">{t('entities.purge.scrubPlain', { name })}</label>
            <p id="epurge-p-{uid}-d" class="desc">{t('entities.purge.scrubPlainHint')}</p>
          </div>
          {#if rewrites}
            <p class="warning">{t('entities.purge.scrubWarning')}</p>
          {/if}
        </fieldset>

        <PurgeStorageNote index />

        <p class="code-line">{t('entities.purge.codeLead')} <code>{code}</code></p>
        <TextInput
          label={t('entities.purge.input')}
          bind:value={typed}
          error={inputError}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          class="control mono"
        />
        {#if failure && failureCode !== 'PURGE_CONFIRMATION_MISMATCH'}
          <p class="error" role="alert" tabindex="-1">
            {failureCode === 'ENTITY_NOT_DELETED' ? t('entities.purge.notDeleted') : errorMessage(failure)}
          </p>
        {/if}
      </form>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if result || failureCode === 'ENTITY_NOT_DELETED'}
      <Button id={closeId} variant="primary" onclick={() => (open = false)}>{t('common.close')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      <Button type="submit" form={formId} variant="danger" icon="trash" disabled={!ready} loading={busy}>
        {t('entities.purge.confirm')}
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .which {
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }
  h3 {
    font-size: var(--fs-md);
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
  .preview {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .lead {
    font-weight: var(--fw-medium);
  }
  .client-notes {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin-top: var(--sp-2);
  }
  .lead.stale {
    opacity: 0.6;
  }
  .counts {
    margin: var(--sp-2) 0 0;
    padding-inline-start: var(--sp-5);
  }
  .scrub {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .check {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: var(--sp-3);
    row-gap: var(--sp-1);
    align-items: start;
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    margin: 0.15rem 0 0;
    accent-color: var(--c-accent);
  }
  .check label {
    font-weight: var(--fw-medium);
  }
  .desc {
    grid-column: 2;
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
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
