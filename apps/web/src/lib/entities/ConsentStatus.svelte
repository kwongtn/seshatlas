<script lang="ts">
  // Consent (SPEC §9, §10.5), shown inside "In exports" as one status line with two disclosure buttons:
  // Change records what the person said about their details going to a model, as their own statement
  // with when they said it (the latest is current; every one is kept); History lists the records,
  // read only. For a client the least redaction offered is pseudonyms, so their name never leaves as written.
  import {
    type EntityConsentState,
    type EntityView,
    type RedactionProfile,
    toOffsetTimestamp,
    zonedTimestamp,
  } from '@seshatlas/core';
  import { onMount, tick, untrack } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Select from '../components/Select.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage, fieldErrors } from '../errors.js';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import ChoiceList from './ChoiceList.svelte';
  import ConsentBadge from './ConsentBadge.svelte';

  interface Props {
    entity: EntityView;
    consent: EntityConsentState;
    tz: string;
    readonly?: boolean;
    onrecorded: () => void;
  }
  let { entity, consent, tz, readonly = false, onrecorded }: Props = $props();

  const uid = $props.id();
  const nowWall = (zone: string) => toOffsetTimestamp(Date.now(), zone).slice(0, 16);
  const floors = $derived<RedactionProfile[]>(
    entity.is_client ? ['pseudonymize', 'strip'] : ['none', 'pseudonymize', 'strip'],
  );
  // Arriving by a "record consent" link (#consent) opens Change; only one panel is open at a time.
  const arrivedByLink = typeof location !== 'undefined' && location.hash === '#consent';
  let panel = $state<'change' | 'history' | null>(
    untrack(() => (arrivedByLink && !readonly ? 'change' : null)),
  );
  let root = $state<HTMLElement>();
  let answer = $state<'yes' | 'no'>('yes');
  let floor = $state<RedactionProfile>(untrack(() => (entity.is_client ? 'pseudonymize' : 'none')));
  let when = $state(untrack(() => nowWall(tz)));
  let whenEdited = false;
  let note = $state('');
  let errors = $state.raw(new Map<string, string>());
  let failure = $state.raw<unknown>(null);
  let busy = $state(false);
  let form = $state<HTMLFormElement>();

  $effect(() => {
    if (!floors.includes(untrack(() => floor))) floor = 'pseudonymize';
  });
  // The zone can arrive after the form (settings load late): "now" follows it until edited.
  $effect(() => {
    const zone = tz;
    if (!whenEdited) when = nowWall(zone);
  });
  // The page renders after the router looked for #consent, so scroll to the line once it exists.
  onMount(() => {
    if (arrivedByLink) root?.scrollIntoView?.();
  });

  async function toggle(next: 'change' | 'history') {
    panel = panel === next ? null : next;
    if (panel !== 'change') return;
    await tick();
    form?.querySelector<HTMLElement>('input[type="radio"]:checked, input, select')?.focus();
  }

  /** Closes Change and puts focus back on the button that opened it. */
  async function closeChange() {
    panel = null;
    await tick();
    document.getElementById(`${uid}-change-btn`)?.focus();
  }

  function cancel() {
    answer = 'yes';
    floor = entity.is_client ? 'pseudonymize' : 'none';
    note = '';
    whenEdited = false;
    when = nowWall(tz);
    errors = new Map();
    failure = null;
    void closeChange();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.stopPropagation();
    void closeChange();
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    errors = new Map();
    failure = null;
    let recorded_at: string | null = null;
    try {
      recorded_at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when) ? zonedTimestamp(when, tz) : null;
    } catch {
      recorded_at = null;
    }
    if (!recorded_at) {
      errors = new Map([['recorded_at', t('entities.consent.whenRequired')]]);
      await tick();
      form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    busy = true;
    try {
      const text = note.trim();
      await call('POST /api/entities/:id/consent', {
        params: { id: entity.id },
        body: {
          llm_export: answer === 'yes',
          ...(answer === 'yes' ? { redaction_min: floor } : {}),
          recorded_at,
          ...(text ? { note: text } : {}),
        },
      });
      toasts.show(t('entities.consent.recorded', { name: entity.name }), { tone: 'success' });
      note = '';
      whenEdited = false;
      when = nowWall(tz);
      onrecorded();
      await closeChange();
    } catch (error) {
      failure = error;
      errors = fieldErrors(error);
      await tick();
      form?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus();
    } finally {
      busy = false;
    }
  }
</script>

<div id="consent" class="consent" bind:this={root}>
  <div class="now" class:blocked={!consent.export_allowed} role="group" aria-labelledby="{uid}-status">
    <div class="line">
      <span id="{uid}-status"><ConsentBadge status={consent.status} /></span>
      <div class="actions">
        {#if !readonly}
          <Button
            id="{uid}-change-btn"
            size="sm"
            icon="edit"
            aria-expanded={panel === 'change'}
            aria-controls="{uid}-change"
            onclick={() => toggle('change')}
          >
            {t('entities.consent.change')}
          </Button>
        {/if}
        <Button
          id="{uid}-history-btn"
          size="sm"
          icon="history"
          aria-expanded={panel === 'history'}
          aria-controls="{uid}-history"
          onclick={() => toggle('history')}
        >
          {t('entities.consent.history')}
        </Button>
      </div>
    </div>
    <p>{t('entities.consent.explain', { status: consent.status, name: entity.name })}</p>
    <p class="meta">
      {t('entities.consent.floor', { profile: t('llm.redaction', { profile: consent.redaction_min }) })}
      · {t('entities.consent.profileHint', { profile: consent.redaction_min, pseudonym: entity.pseudonym })}
    </p>
  </div>

  {#if !readonly}
    <div id="{uid}-change" hidden={panel !== 'change'}>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Esc is a shortcut; Cancel does the same) -->
      <form
        bind:this={form}
        class="card"
        novalidate
        onsubmit={submit}
        {onkeydown}
        aria-labelledby="{uid}-form"
      >
        <h3 id="{uid}-form">{t('entities.consent.formTitle')}</h3>
        <p class="meta">{t('entities.consent.formLead', { name: entity.name })}</p>
        <ChoiceList
          label={t('entities.consent.answer')}
          options={[
            { value: 'yes', label: t('entities.consent.yes'), description: t('entities.consent.yesHint') },
            { value: 'no', label: t('entities.consent.no'), description: t('entities.consent.noHint') },
          ]}
          bind:value={answer}
        />
        {#if answer === 'yes'}
          <Select
            label={t('entities.consent.redactionMin')}
            options={floors.map((p) => ({ value: p, label: t('llm.redaction', { profile: p }) }))}
            hint={entity.is_client ? t('entities.consent.clientFloor') : t('entities.consent.floorHint')}
            bind:value={floor}
            error={errors.get('redaction_min')}
          />
        {/if}
        <TextInput
          type="datetime-local"
          label={t('entities.consent.when')}
          hint={t('entities.consent.whenHint', { tz })}
          oninput={() => (whenEdited = true)}
          bind:value={when}
          error={errors.get('recorded_at')}
        />
        <TextInput
          label={t('entities.consent.note')}
          optional
          maxlength={1000}
          hint={t('entities.consent.noteHint')}
          bind:value={note}
          error={errors.get('note')}
        />
        {#if failure && !errors.size}<p class="error" role="alert" tabindex="-1">{errorMessage(failure)}</p>{/if}
        <div class="cluster">
          <Button type="submit" variant="primary" icon="shield" loading={busy}>{t('entities.consent.submit')}</Button>
          <Button variant="ghost" onclick={cancel}>{t('common.cancel')}</Button>
        </div>
      </form>
    </div>
  {/if}

  <div id="{uid}-history" hidden={panel !== 'history'}>
    {#if consent.history.length === 0}
      <p class="meta">{t('entities.consent.historyEmpty')}</p>
    {:else}
      <ol aria-label={t('entities.consent.history')}>
        {#each consent.history as c, i (c.id)}
          <li>
            <div class="cluster">
              <Badge tone={c.llm_export ? 'success' : 'danger'} icon={c.llm_export ? 'check' : 'lock'}>
                {c.llm_export ? t('entities.consent.agreed') : t('entities.consent.refused')}
              </Badge>
              {#if i === 0}<Badge tone="accent">{t('entities.consent.current')}</Badge>{/if}
              <time class="meta" datetime={c.recorded_at}>{formatWhen(c.recorded_at, tz)}</time>
            </div>
            {#if c.llm_export && c.redaction_min}
              <p class="meta">{t('entities.consent.floor', { profile: t('llm.redaction', { profile: c.redaction_min }) })}</p>
            {/if}
            {#if c.note}<p class="note">{c.note}</p>{/if}
          </li>
        {/each}
      </ol>
    {/if}
  </div>
</div>

<style>
  .consent {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    scroll-margin-top: var(--sp-6);
  }
  h3 {
    font-size: var(--fs-md);
  }
  .now {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .now.blocked {
    background: var(--c-danger-soft);
  }
  .now p {
    max-width: var(--measure);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-4);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  /* The open panel's button reads as pressed. */
  .actions :global(.btn[aria-expanded='true']) {
    background: var(--c-accent-soft);
    border-color: var(--c-accent);
    color: var(--c-accent);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
  }
  ol {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding-bottom: var(--sp-3);
    border-bottom: 1px solid var(--c-line);
  }
  .note {
    margin-top: var(--sp-1);
    font-style: italic;
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
