<script lang="ts">
  // Export for another instance (ET, ADR-0117): the entry, the readings it is in and their photos as a transfer zip. For each
  // entry connected to it the person chooses to bring it along or to send a placeholder with a name they give. Every entry
  // starts as a placeholder named with its pseudonym, so nothing real leaves unless the person says so. The note says what a
  // placeholder is not: anonymisation. After the download the count of names the scrub could not replace is shown.
  import { isAppError, type TransferChoice, type TransferRelated } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { postTransferFile, saveFile } from '../api/binary.js';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Icon from '../components/Icon.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import ChoiceList from './ChoiceList.svelte';

  interface Props {
    open: boolean;
    id: string;
    name: string;
    /** The entry itself is a client: its client record travels with it, so the dialog says so. */
    client?: boolean;
    onclose?: () => void;
  }
  let { open = $bindable(), id, name, client = false, onclose }: Props = $props();

  type Mode = TransferChoice['mode'];
  const uid = $props.id();
  const formId = `etx-form-${uid}`;
  const resultId = `etx-result-${uid}`;

  let related = $state.raw<TransferRelated | null>(null);
  let loadFailure = $state.raw<unknown>(null);
  let includeReadings = $state(true);
  let choices = $state<Record<string, { mode: Mode; name: string }>>({});
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let result = $state.raw<{ file: string; skipped: number } | null>(null);
  let nameErrors = $state.raw(new Map<string, string>());
  let latest = 0;

  function load() {
    const mine = ++latest;
    related = null;
    loadFailure = null;
    call('GET /api/entities/:id/transfer/related', { params: { id } }).then(
      (res) => {
        if (mine !== latest) return;
        choices = Object.fromEntries(
          res.entities.map((e) => [e.id, { mode: 'placeholder' as Mode, name: e.pseudonym }]),
        );
        related = res;
      },
      (err: unknown) => {
        if (mine === latest) loadFailure = err;
      },
    );
  }

  // Every opening starts clean: the connected entries may have changed since the last one.
  $effect(() => {
    if (!open) return;
    untrack(() => {
      includeReadings = true;
      busy = false;
      failure = null;
      result = null;
      nameErrors = new Map();
      load();
    });
  });

  // With readings off only the link targets are related; the others would be refused (REFERENCE_INVALID).
  const shown = $derived(
    (related?.entities ?? []).filter((e) => includeReadings || e.why.includes('link')),
  );
  const broughtClient = $derived(shown.some((e) => e.is_client && choices[e.id]?.mode === 'bring'));

  function bodyOf() {
    const errors = new Map<string, string>();
    const chosen: Record<string, TransferChoice> = {};
    for (const e of shown) {
      const c = choices[e.id];
      if (!c) continue;
      if (c.mode === 'bring') chosen[e.id] = { mode: 'bring' };
      else if (c.name.trim()) chosen[e.id] = { mode: 'placeholder', name: c.name.trim() };
      else errors.set(e.id, t('entities.transfer.export.nameRequired'));
    }
    return { body: { include_readings: includeReadings, related: chosen }, errors };
  }

  // 422 PLACEHOLDER_NAME_TAKEN points at /body/related/<id>/name: the message goes to that field.
  function takenFields(e: unknown): Map<string, string> {
    const out = new Map<string, string>();
    if (isAppError(e) && e.code === 'PLACEHOLDER_NAME_TAKEN')
      for (const d of e.errors) {
        const found = /\/related\/([^/]+)\/name$/.exec(d.pointer ?? '');
        if (found?.[1]) out.set(found[1], t('entities.transfer.export.nameTaken'));
      }
    return out;
  }

  async function submit(e?: SubmitEvent) {
    e?.preventDefault();
    if (busy || !related) return;
    const { body, errors } = bodyOf();
    nameErrors = errors;
    failure = null;
    if (!errors.size) {
      busy = true;
      try {
        const file = await postTransferFile(id, body);
        // No toast: the dialog says it, and nothing here names anyone.
        result = { file: saveFile(file, 'seshatlas-transfer.zip'), skipped: file.skipped };
      } catch (err) {
        failure = err;
        nameErrors = takenFields(err);
      } finally {
        busy = false;
      }
    }
    await tick();
    document
      .querySelector<HTMLElement>(
        `#${resultId}, #${formId} [aria-invalid="true"], #${formId} [role="alert"]`,
      )
      ?.focus();
  }

  const failureText = $derived(
    failure &&
      !(isAppError(failure) && failure.code === 'PLACEHOLDER_NAME_TAKEN' && nameErrors.size)
      ? errorMessage(failure)
      : undefined,
  );
</script>

<Dialog
  bind:open
  title={t('entities.transfer.export.title')}
  size="lg"
  onclose={() => {
    // The names of the connected entries are not kept in the closed dialog.
    latest++;
    related = null;
    choices = {};
    result = null;
    failure = null;
    onclose?.();
  }}
>
  {#snippet children()}
    {#if result}
      <div id={resultId} class="stack result" tabindex="-1" aria-live="polite">
        <h3>{t('entities.transfer.export.doneTitle')}</h3>
        <p>{t('entities.transfer.export.doneBody', { file: result.file })}</p>
        {#if result.skipped > 0}
          <p class="warning">
            <Icon name="alert" size={18} />
            <span>{t('entities.transfer.export.doneSkipped', { count: result.skipped })}</span>
          </p>
        {/if}
      </div>
    {:else}
      <form id={formId} class="stack" novalidate onsubmit={submit}>
        <p>{t('entities.transfer.export.lead', { name })}</p>

        {#if loadFailure}
          <ErrorState error={loadFailure} onretry={load} compact />
        {:else if !related}
          <p class="meta" role="status">{t('entities.transfer.export.loading')}</p>
        {:else}
          <div class="check">
            <input
              id="etx-r-{uid}"
              type="checkbox"
              aria-describedby="etx-r-{uid}-d"
              bind:checked={includeReadings}
            />
            <label for="etx-r-{uid}">{t('entities.transfer.export.readings')}</label>
            <p id="etx-r-{uid}-d" class="desc">
              {includeReadings
                ? t('entities.transfer.export.readingsOn', {
                    readings: related.readings,
                    attachments: related.attachments,
                  })
                : t('entities.transfer.export.readingsOff')}
            </p>
            {#if includeReadings && related.sessions_excluded > 0}
              <p class="desc">
                {t('entities.transfer.export.sessions', { count: related.sessions_excluded })}
              </p>
            {/if}
          </div>

          <section class="stack" aria-labelledby="etx-rel-{uid}">
            <h3 id="etx-rel-{uid}">{t('entities.transfer.export.relatedTitle')}</h3>
            {#if shown.length === 0}
              <p class="meta">{t('entities.transfer.export.none')}</p>
            {:else}
              <p class="meta">{t('entities.transfer.export.relatedLead')}</p>
              <ul class="entries">
                {#each shown as e (e.id)}
                  {@const c = choices[e.id]}
                  <li class="entry">
                    <p class="who">
                      <span class="serif nm">{e.name}</span>
                      <Badge>{t('entities.type', { type: e.type })}</Badge>
                      {#if e.is_client}<Badge icon="users">{t('entities.page.client')}</Badge>{/if}
                      {#if e.trashed}<Badge icon="trash">{t('entities.transfer.export.trashed')}</Badge>{/if}
                    </p>
                    <p class="meta">
                      {e.why.map((why) => t('entities.transfer.export.why', { why })).join(' · ')}
                    </p>
                    {#if c}
                      <ChoiceList
                        label={t('entities.transfer.export.choiceLegend', { name: e.name })}
                        options={[
                          {
                            value: 'placeholder',
                            label: t('entities.transfer.export.placeholder'),
                            description: t('entities.transfer.export.placeholderHint'),
                          },
                          {
                            value: 'bring',
                            label: t('entities.transfer.export.bring'),
                            description: e.is_client
                              ? `${t('entities.transfer.export.bringHint')} ${t('entities.transfer.export.bringClientHint')}`
                              : t('entities.transfer.export.bringHint'),
                          },
                        ]}
                        bind:value={c.mode}
                      />
                      {#if c.mode === 'placeholder'}
                        <TextInput
                          label={t('entities.transfer.export.nameLabel', { name: e.name })}
                          hint={t('entities.transfer.export.nameHint')}
                          error={nameErrors.get(e.id)}
                          autocomplete="off"
                          maxlength={200}
                          bind:value={c.name}
                        />
                      {/if}
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </section>

          <div class="note">
            <p class="note-title"><Icon name="info" size={18} /> {t('entities.transfer.export.noteTitle')}</p>
            <p>{t('entities.transfer.export.note')}</p>
          </div>
          {#if client || broughtClient}
            <p class="warning">
              <Icon name="alert" size={18} />
              <span>{t('entities.transfer.export.clientWarn')}</span>
            </p>
          {/if}
        {/if}
        {#if failureText}
          <p class="error" role="alert" tabindex="-1">{failureText}</p>
        {/if}
      </form>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if result}
      <Button variant="primary" onclick={() => (open = false)}>{t('common.close')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      <Button type="submit" form={formId} variant="primary" icon="download" disabled={!related} loading={busy}>
        {busy ? t('entities.transfer.export.making') : t('entities.transfer.export.submit')}
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  h3 {
    font-size: var(--fs-md);
  }
  .entries {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .entry {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .nm {
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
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
  .note,
  .warning {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    font-size: var(--fs-sm);
  }
  .note {
    background: var(--c-paper-sunken);
  }
  .note-title {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-medium);
  }
  .warning {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    background: var(--c-warning-soft);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .result:focus {
    outline: none;
  }
</style>
