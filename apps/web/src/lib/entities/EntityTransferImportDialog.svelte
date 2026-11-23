<script lang="ts">
  // Import an entry made by "Export for another instance" (ET, ADR-0117). Choosing the zip runs a dry run at once (it writes
  // nothing); the report has one card per incoming entry with the server's default and the choices to change it. "Check again"
  // runs the dry run with those choices; "Import" is open only for a check that has no blocking point, that the person has not
  // changed since, and, when this same file was imported before, that they ticked the box. No toast: nothing here names anyone.
  import {
    isAppError,
    type TransferImportOptions,
    type TransferImportReport,
  } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import Field from '../components/Field.svelte';
  import Icon from '../components/Icon.svelte';
  import { errorMessage } from '../errors.js';
  import { i18n, type MessageKey, t } from '../i18n/index.svelte.js';
  import EntityTransferImportCard, {
    type CardPatch,
    type CardView,
  } from './EntityTransferImportCard.svelte';
  import { formatBytes } from './entity.js';
  import TransferIssueList from './TransferIssueList.svelte';

  interface Props {
    open: boolean;
    /** The entries were written: the page reloads its list. */
    onimported?: () => void;
    onclose?: () => void;
  }
  let { open = $bindable(), onimported, onclose }: Props = $props();

  const uid = $props.id();
  const headId = `eti-head-${uid}`;
  const alertId = `eti-alert-${uid}`;
  const doneId = `eti-done-${uid}`;
  const INVALID = new Set([
    'NOT_A_ZIP',
    'NO_MANIFEST',
    'MANIFEST',
    'FILE',
    'MISMATCH',
    'REFERENCE',
    'ATTACHMENT',
  ]);

  let input = $state<HTMLInputElement>();
  let file = $state.raw<File | null>(null);
  let report = $state.raw<TransferImportReport | null>(null);
  // What the person changed, whole decisions per incoming entry id; an entry not in here has the server's default.
  let drafts = $state<Record<string, CardView>>({});
  // The options of the last check, as sent. A commit sends exactly these.
  let checkedText = $state('');
  let checking = $state(false);
  let importing = $state(false);
  let failure = $state.raw<unknown>(null);
  let again = $state(false);
  let announce = $state('');
  let latest = 0;

  function reset() {
    latest++;
    file = null;
    report = null;
    drafts = {};
    checkedText = '';
    checking = false;
    importing = false;
    failure = null;
    again = false;
    announce = '';
  }
  function clear() {
    reset();
    if (input) input.value = '';
  }
  // A file is never kept between two openings, nor after the dialog closes.
  $effect(() => {
    if (open) untrack(clear);
  });

  const viewOf = (e: TransferImportReport['entities'][number]): CardView =>
    drafts[e.id] ?? {
      action: e.action,
      into: e.merge_into?.id,
      intoName: e.merge_into?.name,
      prefer: e.prefer ?? 'mine',
      name: undefined,
    };
  function patch(e: TransferImportReport['entities'][number], p: CardPatch) {
    drafts[e.id] = { ...viewOf(e), ...p };
  }

  // The decisions the person made, in the wire form. A merge with no target yet is not sent: the check waits for it.
  const built = $derived.by(() => {
    const decisions: NonNullable<TransferImportOptions['decisions']> = {};
    let incomplete = false;
    for (const [id, d] of Object.entries(drafts)) {
      if (d.action === 'merge') {
        if (d.into) decisions[id] = { action: 'merge', into: d.into, prefer: d.prefer };
        else incomplete = true;
      } else if (d.action === 'skip') decisions[id] = { action: 'skip' };
      else {
        const name = d.name?.trim();
        decisions[id] = name ? { action: d.action, name } : { action: d.action };
      }
    }
    return { text: JSON.stringify({ decisions }), incomplete };
  });
  const dirty = $derived(!!report && built.text !== checkedText);
  const committed = $derived(report?.committed);
  const alreadyImported = $derived(
    report?.issues.some((i) => i.code === 'ALREADY_IMPORTED') ?? false,
  );
  const canImport = $derived(
    !!report &&
      !committed &&
      !report.blocking &&
      !dirty &&
      !built.incomplete &&
      (!alreadyImported || again) &&
      !checking &&
      !importing,
  );

  const failureText = $derived.by(() => {
    if (!failure) return undefined;
    if (isAppError(failure)) {
      const reason = failure.errors[0]?.code;
      // A reason this build does not know (the server may grow new ones) is still said in plain words.
      if (failure.code === 'TRANSFER_INVALID')
        return t(
          reason && INVALID.has(reason)
            ? (`entities.transfer.import.invalid.${reason}` as MessageKey)
            : 'entities.transfer.import.invalid.other',
        );
      // An import is running for someone on this server (one at a time on the instance).
      if (failure.code === 'IMPORT_BUSY') return t('entities.transfer.import.busy');
      // The account changed after the check, or a point is still open: nothing was written.
      if (failure.code === 'TRANSFER_BLOCKED') return t('entities.transfer.import.changed');
    }
    return errorMessage(failure);
  });

  async function settle(target: string) {
    await tick();
    document.getElementById(failure ? alertId : target)?.focus();
  }

  async function check() {
    if (!file || importing) return;
    const mine = ++latest;
    const sent = built.text;
    checking = true;
    failure = null;
    announce = t('entities.transfer.import.checking');
    try {
      const res = await call('POST /api/entity-transfer/import', {
        body: { file, options: sent, dry_run: 'true' },
      });
      if (mine !== latest) return;
      report = res;
      checkedText = sent;
    } catch (e) {
      if (mine !== latest) return;
      failure = e;
    } finally {
      if (mine === latest) {
        checking = false;
        announce = '';
      }
    }
    await settle(headId);
  }

  async function commit() {
    if (!file || !canImport) return;
    importing = true;
    failure = null;
    announce = t('entities.transfer.import.importing');
    try {
      report = await call('POST /api/entity-transfer/import', {
        body: { file, options: checkedText, dry_run: 'false' },
      });
      onimported?.();
    } catch (e) {
      failure = e;
      // The check is out of date (the account changed, or a point is open): the person must check again.
      if (isAppError(e) && e.code === 'TRANSFER_BLOCKED') checkedText = '';
    } finally {
      importing = false;
      announce = '';
    }
    await settle(doneId);
  }

  function chose() {
    const picked = input?.files?.[0] ?? null;
    reset();
    file = picked;
    if (picked) void check();
  }
</script>

<Dialog
  bind:open
  title={t('entities.transfer.import.title')}
  size="lg"
  initialFocus="input[type=file]"
  onclose={() => {
    clear();
    onclose?.();
  }}
>
  {#snippet children()}
    <!-- A check or an import that starts with a report on screen: the report is not replaced by a message, so this says it. -->
    <span class="visually-hidden" role="status">{report ? announce : ''}</span>
    {#if committed}
      <div id={doneId} class="stack done" tabindex="-1">
        <h3>{t('entities.transfer.import.doneTitle')}</h3>
        <ul>
          <li>{t('entities.transfer.import.doneCreated', { count: committed.entities_created })}</li>
          <li>{t('entities.transfer.import.doneMerged', { count: committed.entities_merged })}</li>
          <li>{t('entities.transfer.import.doneReadings', { count: committed.readings_imported })}</li>
          <li>{t('entities.transfer.import.donePhotos', { count: committed.attachments_added })}</li>
        </ul>
        {#if committed.root_id}
          <p>
            <a href={resolve('/entities/[id]', { id: committed.root_id })}>{t('entities.transfer.import.openRoot')}</a>
          </p>
        {:else}
          <p class="meta">{t('entities.transfer.import.rootSkipped')}</p>
        {/if}
      </div>
    {:else}
      <div class="stack">
        <p>{t('entities.transfer.import.lead')}</p>
        <Field label={t('entities.transfer.import.file')} hint={t('entities.transfer.import.fileHint')}>
          {#snippet children({ id, describedby })}
            <input
              bind:this={input}
              class="control"
              {id}
              type="file"
              accept=".zip,application/zip"
              aria-describedby={describedby}
              onchange={chose}
            />
          {/snippet}
        </Field>

        {#if failureText}
          <p id={alertId} class="error" role="alert" tabindex="-1">{failureText}</p>
        {/if}
        {#if checking && !report}
          <p class="meta" role="status">{t('entities.transfer.import.checking')}</p>
        {/if}

        <!-- Always in the page, so that what appears in it is announced: the summary of the check, what blocks it, and "you changed a choice". -->
        <div class="stack" aria-live="polite">
          {#if report}
            <p id={headId} class="lead" tabindex="-1">
              {t('entities.transfer.import.reportLead', { count: report.entities.length })}
            </p>
            {#if report.blocking}
              <p class="note blocking">
                <Icon name="alert" size={18} />
                <span>{t('entities.transfer.import.blocking')}</span>
              </p>
            {/if}
            {#if dirty || built.incomplete}
              <p class="note">
                <Icon name="info" size={18} />
                <span>
                  {built.incomplete
                    ? t('entities.transfer.import.needTarget')
                    : t('entities.transfer.import.stale')}
                </span>
              </p>
            {/if}
          {/if}
        </div>

        {#if report}
          <div class="stack" aria-busy={checking}>
            {#if report.issues.length}
              <section class="stack" aria-label={t('entities.transfer.import.issues')}>
                <TransferIssueList issues={report.issues} />
                {#if alreadyImported}
                  <div class="check">
                    <input id="eti-again-{uid}" type="checkbox" bind:checked={again} />
                    <label for="eti-again-{uid}">{t('entities.transfer.import.again')}</label>
                  </div>
                {/if}
              </section>
            {/if}

            <section class="stack" aria-labelledby="eti-entries-{uid}">
              <h3 id="eti-entries-{uid}">{t('entities.transfer.import.entries')}</h3>
              <ol class="cards">
                {#each report.entities as e (e.id)}
                  <li>
                    <EntityTransferImportCard entry={e} view={viewOf(e)} onpatch={(p) => patch(e, p)} />
                  </li>
                {/each}
              </ol>
            </section>

            <section class="stack" aria-labelledby="eti-totals-{uid}">
              <h3 id="eti-totals-{uid}">{t('entities.transfer.import.totals')}</h3>
              {#if report.readings.in_zip === 0}
                <p class="meta">{t('entities.transfer.import.totalsNone')}</p>
              {:else}
                <ul>
                  <li>{t('entities.transfer.import.totalsToImport', { count: report.readings.to_import })}</li>
                  {#if report.readings.already_here}
                    <li>{t('entities.transfer.import.totalsHere', { count: report.readings.already_here })}</li>
                  {/if}
                  {#if report.readings.unresolved}
                    <li>{t('entities.transfer.import.totalsLeftOut', { count: report.readings.unresolved })}</li>
                  {/if}
                  {#if report.attachments.count}
                    <li>
                      {t('entities.transfer.import.totalsPhotos', {
                        count: report.attachments.count,
                        size: formatBytes(report.attachments.bytes, i18n.locale),
                      })}
                    </li>
                  {/if}
                </ul>
                <p class="meta">{t('entities.transfer.import.totalsStatus')}</p>
              {/if}
            </section>
          </div>
        {/if}
      </div>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if committed}
      <Button variant="primary" onclick={() => (open = false)}>{t('common.close')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      {#if report || (file && failure)}
        <Button icon="loop" loading={checking} disabled={built.incomplete || importing} onclick={check}>
          {t('entities.transfer.import.checkAgain')}
        </Button>
      {/if}
      {#if report}
        <Button variant="primary" icon="upload" loading={importing} disabled={!canImport} onclick={commit}>
          {t('entities.transfer.import.open')}
        </Button>
      {/if}
    {/if}
  {/snippet}
</Dialog>

<style>
  h3 {
    font-size: var(--fs-md);
  }
  .lead {
    font-weight: var(--fw-medium);
  }
  .lead:focus,
  .done:focus {
    outline: none;
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .note {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .note.blocking {
    background: var(--c-danger-soft);
  }
  .check {
    display: flex;
    gap: var(--sp-3);
    align-items: center;
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--c-accent);
  }
  .check label {
    font-weight: var(--fw-medium);
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
