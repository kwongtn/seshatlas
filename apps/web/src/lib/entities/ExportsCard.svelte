<script lang="ts">
  // The entity page's one card for what leaves the system about a person (ADR-0024, ADR-0017, ADR-0062).
  // Resting: the consent status, Change and History at the right, and one line saying how the person
  // appears in exports now. Change opens inside the card: for anyone who is not a client first how they appear
  // (a choice, saved as a consent record), then what they said about LLM export (their own statement with when,
  // the latest is current, every one is kept). A client is always at least a pseudonym, so only the second.
  // History lists the records, read only.
  import {
    type ConsentChannel,
    type ConsentTextView,
    type EntityConsentState,
    type EntityView,
    type RedactionProfile,
    toOffsetTimestamp,
    zonedTimestamp,
  } from '@seshatlas/core';
  import { onMount, tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Disclosure from '../components/Disclosure.svelte';
  import Select from '../components/Select.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage, fieldErrors } from '../errors.js';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import ChoiceList from './ChoiceList.svelte';
  import ConsentBadge from './ConsentBadge.svelte';
  import ExportsChoice from './ExportsChoice.svelte';
  import { professionalOn } from './entity.js';
  import { exportsFloor, recordExportsChoice } from './exports-choice.js';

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
  let changePanel = $state<HTMLElement>();
  const blocked = $derived(consent.status === 'missing' || consent.status === 'refused');

  // M9: while Professional is on, a client's agreement cites the consent text version and the channel it was given by.
  const CHANNELS: ConsentChannel[] = ['in_person', 'online', 'email', 'paper', 'other'];
  const pro = $derived(entity.is_client && professionalOn());
  let texts = $state.raw<ConsentTextView[] | null>(null);
  let textsFailure = $state.raw<unknown>(null);
  let textsLoading = false;
  let pickedVersion = $state('');
  let channel = $state<ConsentChannel | ''>('');
  // Newest first; the latest is the default.
  const versionValue = $derived(pickedVersion || String(texts?.[0]?.version ?? ''));
  const chosenText = $derived(texts?.find((x) => String(x.version) === versionValue));
  const noText = $derived(pro && texts !== null && texts.length === 0);
  // The version the newest consent cites and the latest one, when they differ (D8: the old consent still counts).
  const textChanged = $derived.by(() => {
    const from = consent.history[0]?.text_version;
    const to = consent.current_text_version;
    return pro && consent.text_changed === true && from && to ? { from, to } : null;
  });
  async function loadTexts() {
    if (textsLoading) return;
    textsLoading = true;
    textsFailure = null;
    try {
      texts = (await call('GET /api/consent-texts')).items;
    } catch (error) {
      textsFailure = error;
    } finally {
      textsLoading = false;
    }
  }
  $effect(() => {
    if (pro) untrack(() => void (texts === null && !textsFailure && loadTexts()));
  });

  // How the person appears in exports (not a client).
  const current = $derived(exportsFloor(entity));
  let picked = $state<RedactionProfile | null>(null);
  const shown = $derived(picked ?? current);
  let exportsBusy = $state(false);
  let exportsFailure = $state.raw<unknown>(null);

  // What the person said.
  let answer = $state<'yes' | 'no'>('yes');
  let floor = $state<RedactionProfile>(untrack(() => (entity.is_client ? 'pseudonymize' : 'none')));
  let when = $state(untrack(() => nowWall(tz)));
  let whenEdited = false;
  let note = $state('');
  let errors = $state.raw(new Map<string, string>());
  // An agreement needs a text to cite: until the list arrives, and while there is none, Record waits (a refusal never does).
  const waitingForText = $derived(pro && answer === 'yes' && (noText || texts === null));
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
  // The page renders after the router looked for #consent, so scroll to the card once it exists.
  onMount(() => {
    if (arrivedByLink) root?.scrollIntoView?.();
  });

  async function toggle(next: 'change' | 'history') {
    panel = panel === next ? null : next;
    if (panel === 'change') await focusChange();
  }

  async function focusChange() {
    await tick();
    changePanel?.querySelector<HTMLElement>('input[type="radio"]:checked, input, select')?.focus();
  }

  /** M9: the version, a short fingerprint of the text and the channel a consent was recorded with. */
  const historyLine = (c: EntityConsentState['history'][number]) =>
    [
      c.text_version
        ? t('professional.consent.historyText', {
            version: c.text_version,
            hash: (c.text_hash ?? '').slice(0, 8),
          })
        : '',
      c.channel ? t('professional.consent.channelName', { channel: c.channel }) : '',
    ]
      .filter(Boolean)
      .join(' · ');

  /** "Record consent again" after the text changed: opens Change on the latest version, agreeing. */
  async function again() {
    answer = 'yes';
    pickedVersion = '';
    panel = 'change';
    await focusChange();
  }

  /** Closes Change and puts focus back on the button that opened it. */
  async function closeChange() {
    panel = null;
    await tick();
    document.getElementById(`${uid}-change-btn`)?.focus();
  }

  function cancel() {
    picked = null;
    exportsFailure = null;
    answer = 'yes';
    floor = entity.is_client ? 'pseudonymize' : 'none';
    note = '';
    pickedVersion = '';
    channel = '';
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

  async function saveExports(e: SubmitEvent) {
    e.preventDefault();
    if (exportsBusy || shown === current) return;
    exportsBusy = true;
    exportsFailure = null;
    try {
      await recordExportsChoice(entity.id, entity, shown);
      toasts.show(t('entities.exports.saved', { name: entity.name }), { tone: 'success' });
      picked = null;
      onrecorded();
      await closeChange();
    } catch (error) {
      exportsFailure = error;
    } finally {
      exportsBusy = false;
    }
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
    const cites = pro && answer === 'yes';
    const found = new Map<string, string>();
    if (!recorded_at) found.set('recorded_at', t('entities.consent.whenRequired'));
    if (cites && !versionValue)
      found.set('text_version', t('professional.consent.versionRequired'));
    if (cites && !channel) found.set('channel', t('professional.consent.channelRequired'));
    if (found.size || !recorded_at) {
      errors = found;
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
          ...(cites
            ? { text_version: Number(versionValue), channel: channel as ConsentChannel }
            : {}),
          recorded_at,
          ...(text ? { note: text } : {}),
        },
      });
      toasts.show(t('entities.consent.recorded', { name: entity.name }), { tone: 'success' });
      note = '';
      pickedVersion = '';
      channel = '';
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

<div id="consent" class="card" class:blocked role="group" aria-labelledby="{uid}-status" bind:this={root}>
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
  <p class="state">
    {t('entities.exports.now', {
      // "None" reads oddly as a state of a person; say what happens to the name.
      profile:
        consent.redaction_min === 'none'
          ? t('entities.exports.none')
          : t('llm.redaction', { profile: consent.redaction_min }),
      hint: t('entities.consent.profileHint', {
        profile: consent.redaction_min,
        pseudonym: entity.pseudonym,
      }),
    })}
  </p>
  {#if blocked}
    <p class="state">{t('entities.consent.explain', { status: consent.status, name: entity.name })}</p>
  {/if}
  {#if textChanged}
    <div class="changed" role="status">
      <p>
        {t('professional.consent.changed', { name: entity.name, ...textChanged })}
      </p>
      {#if !readonly}
        <Button size="sm" icon="shield" onclick={again}>{t('professional.consent.again')}</Button>
      {/if}
    </div>
  {/if}

  {#if !readonly}
    <!-- svelte-ignore a11y_no_static_element_interactions (Esc is a shortcut; Cancel does the same) -->
    <div id="{uid}-change" class="panel" hidden={panel !== 'change'} bind:this={changePanel} {onkeydown}>
      {#if !entity.is_client}
        <form novalidate onsubmit={saveExports}>
          <ExportsChoice
            bind:value={() => shown, (v) => (picked = v)}
            pseudonym={entity.pseudonym}
            hint={t('entities.exports.lead', { name: entity.name })}
          />
          {#if exportsFailure}<p class="error" role="alert">{errorMessage(exportsFailure)}</p>{/if}
          <div>
            <Button type="submit" variant="primary" icon="shield" loading={exportsBusy} disabled={shown === current}>
              {t('entities.exports.save')}
            </Button>
          </div>
        </form>
      {/if}
      <form bind:this={form} novalidate onsubmit={submit} aria-labelledby="{uid}-form">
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
        {#if pro && answer === 'yes'}
          {#if noText}
            <p id="{uid}-notext" class="notice">
              {t('professional.consent.noText')}
              <a href={resolve('/settings/consent-texts')}>{t('professional.consent.noTextLink')}</a>
            </p>
          {:else if textsFailure}
            <p id="{uid}-textsfail" class="error" role="alert">
              {t('professional.consent.textsFailed')}
              <Button size="sm" variant="ghost" onclick={loadTexts}>{t('professional.consent.textsRetry')}</Button>
            </p>
          {:else if texts}
            <Select
              label={t('professional.consent.version')}
              options={texts.map((x, i) => ({
                value: String(x.version),
                label: t(i === 0 ? 'professional.consent.versionOptionLatest' : 'professional.consent.versionOption', {
                  version: x.version,
                  title: x.title,
                }),
              }))}
              hint={t('professional.consent.versionHint')}
              bind:value={() => versionValue, (v) => (pickedVersion = v ?? '')}
              error={errors.get('text_version')}
            />
            {#if chosenText}
              <Disclosure id="{uid}-read" label={t('professional.consent.read')}>
                <p class="text">{chosenText.body}</p>
              </Disclosure>
            {/if}
          {/if}
          <Select
            label={t('professional.consent.channel')}
            options={[
              { value: '', label: t('professional.consent.channelChoose') },
              ...CHANNELS.map((c) => ({ value: c, label: t('professional.consent.channelName', { channel: c }) })),
            ]}
            hint={t('professional.consent.channelHint')}
            bind:value={channel}
            error={errors.get('channel')}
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
          <Button
            type="submit"
            variant="primary"
            icon="shield"
            loading={busy}
            disabled={waitingForText}
            aria-describedby={waitingForText ? `${uid}-${noText ? 'notext' : 'textsfail'}` : undefined}
          >
            {t('entities.consent.submit')}
          </Button>
          <Button variant="ghost" onclick={cancel}>{t('common.cancel')}</Button>
        </div>
      </form>
    </div>
  {/if}

  <div id="{uid}-history" class="panel" hidden={panel !== 'history'}>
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
            {#if historyLine(c)}<p class="meta">{historyLine(c)}</p>{/if}
            {#if c.note}<p class="note">{c.note}</p>{/if}
          </li>
        {/each}
      </ol>
    {/if}
  </div>
</div>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    scroll-margin-top: var(--sp-6);
  }
  .card.blocked {
    background: var(--c-danger-soft);
  }
  h3 {
    font-size: var(--fs-md);
  }
  .state {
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
    margin-inline-start: auto;
  }
  /* The open panel's button reads as pressed. */
  .actions :global(.btn[aria-expanded='true']) {
    background: var(--c-accent-soft);
    border-color: var(--c-accent);
    color: var(--c-accent);
  }
  /* Panels open inside the card under a thin divider; no second card. */
  .panel {
    margin-top: var(--sp-2);
    padding-top: var(--sp-4);
    border-top: 1px solid var(--c-line);
  }
  .panel form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .panel form + form {
    margin-top: var(--sp-5);
    padding-top: var(--sp-4);
    border-top: 1px solid var(--c-line);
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
  .changed,
  .notice {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  .changed {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-4);
  }
  .changed p {
    flex: 1 1 18rem;
    max-width: var(--measure);
  }
  /* The consent text as written: line breaks stay, long words wrap. */
  .text {
    max-width: var(--measure);
    margin-top: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
