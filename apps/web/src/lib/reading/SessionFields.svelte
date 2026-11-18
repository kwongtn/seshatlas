<script lang="ts">
  // The session part of the reading form (M9, SPEC §13): the client, the length, how it was held, the fee, a booking reference and
  // the summary the client may read in a report. The client picker offers clients only, and nothing is chosen for the person.
  import type { EntitySummary, SessionMode } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import Combobox from '../components/Combobox.svelte';
  import Select from '../components/Select.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { entityNames } from '../mentions/names.svelte.js';
  import type { SessionDraft } from './draft.js';

  interface Props {
    session: SessionDraft;
    /** The chosen client; null while none is chosen. */
    clientId: string | null;
    /** A purged client leaves an anonymous querent (ADR-0024): its label, shown until another client is chosen. */
    anonymous?: string | null;
    onclient: (id: string) => void;
    /** Findings keyed like the request: `querent`, `session/fee`, ... */
    errors: ReadonlyMap<string, string>;
  }
  let { session = $bindable(), clientId, anonymous = null, onclient, errors }: Props = $props();

  const uid = $props.id();
  const MODES: SessionMode[] = ['in_person', 'online', 'email', 'recorded'];

  let query = $state('');
  let clients = $state.raw<EntitySummary[]>([]);
  // Set only by a successful answer to an empty search, so a failed request never claims there are no clients.
  let noClients = $state(false);
  let changing = $state(false);
  let pickInput = $state<HTMLInputElement>();

  $effect(() => {
    const q = query.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      call('GET /api/entities', {
        query: { is_client: true, limit: 10, ...(q ? { q } : {}) },
        signal: ctrl.signal,
      }).then(
        (found) => {
          for (const e of found.items) entityNames.remember(e);
          clients = found.items;
          if (!q) noClients = found.items.length === 0;
        },
        () => {},
      );
    }, 80);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  });
  $effect(() => {
    if (clientId) void entityNames.load([clientId]);
  });

  const clientName = $derived.by(() => {
    if (!clientId) return '';
    const known = entityNames.get(clientId);
    return known === null ? t('detail.entityGone') : (known?.name ?? '…');
  });
  // `querent`: not a client or none chosen; `querent/id`: the entity is gone (the server's reference check).
  const clientError = $derived(errors.get('querent') ?? errors.get('querent/id'));
  // A refusal puts the picker back in view, so the message sits on a field that can take focus.
  const picking = $derived(!clientId || changing || !!clientError);

  async function change() {
    changing = true;
    await tick();
    pickInput?.focus();
  }
</script>

<fieldset class="session">
  <legend>{t('professionalSession.fields.legend')}</legend>

  <div class="client" role="group" aria-labelledby="{uid}-client">
    <p class="label" id="{uid}-client">{t('professionalSession.client.label')}</p>
    {#if clientId}
      <p class="cluster">
        <Chip icon="users" tone="accent" label={clientName} />
        <Button size="sm" variant="ghost" icon="edit" aria-expanded={picking} onclick={change}>{t('professionalSession.client.change')}</Button>
      </p>
    {:else if anonymous}
      <p class="meta">{t('detail.forSomeone', { label: anonymous })}</p>
    {/if}
    {#if picking}
      {#if noClients && !query.trim()}
        <p>{t('professionalSession.client.none')}</p>
        {#if clientError}<p class="problem" role="alert">{clientError}</p>{/if}
        <p class="cluster">
          <Button size="sm" icon="plus" href={resolve('/entities/new?client=1')}>{t('professionalSession.client.add')}</Button>
        </p>
        <p class="meta">{t('professionalSession.client.addNote')}</p>
      {:else}
        <Combobox
          label={t('professionalSession.client.find')}
          hint={t('professionalSession.client.findHint')}
          items={clients}
          getKey={(e) => e.id}
          getLabel={(e) => e.name}
          score={() => 1}
          showAllWhenEmpty
          error={clientError}
          bind:query
          bind:input={pickInput}
          onselect={(e) => {
            entityNames.remember(e);
            query = '';
            changing = false;
            onclient(e.id);
          }}
        >
          {#snippet option(e)}
            <span class="name">{e.name}</span>
            {#if e.aliases.length}<span class="meta">{e.aliases.slice(0, 3).join(' · ')}</span>{/if}
          {/snippet}
        </Combobox>
      {/if}
    {/if}
  </div>

  <div class="two-col">
    <TextInput
      label={t('professionalSession.duration.label')}
      hint={t('professionalSession.duration.hint')}
      optional
      inputmode="numeric"
      autocomplete="off"
      maxlength={4}
      bind:value={session.duration_min}
      error={errors.get('session/duration_min')}
    />
    <Select
      label={t('professionalSession.mode.label')}
      bind:value={session.mode}
      options={MODES.map((mode) => ({ value: mode, label: t('professionalSession.mode', { mode }) }))}
      error={errors.get('session/mode')}
    />
  </div>
  <div class="two-col">
    <TextInput
      label={t('professionalSession.fee.label')}
      hint={t('professionalSession.fee.hint')}
      optional
      inputmode="decimal"
      autocomplete="off"
      maxlength={14}
      bind:value={session.fee}
      error={errors.get('session/fee')}
    />
    <TextInput
      label={t('professionalSession.currency.label')}
      hint={t('professionalSession.currency.hint')}
      optional
      autocomplete="off"
      autocapitalize="characters"
      spellcheck={false}
      maxlength={3}
      bind:value={session.currency}
      error={errors.get('session/currency')}
    />
  </div>
  <TextInput
    label={t('professionalSession.booking.label')}
    hint={t('professionalSession.booking.hint')}
    optional
    autocomplete="off"
    maxlength={500}
    bind:value={session.booking_ref}
    error={errors.get('session/booking_ref')}
  />
  <TextArea
    label={t('professionalSession.summary.label')}
    hint={t('professionalSession.summary.hint')}
    optional
    rows={4}
    maxlength={5000}
    bind:value={session.client_visible_summary}
    error={errors.get('session/client_visible_summary')}
  />
</fieldset>

<style>
  .session {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
    margin: 0;
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  legend {
    padding: 0 var(--sp-2);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-sm);
  }
  .client {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  /* A long client name wraps instead of pushing the page wider than a phone. */
  .client :global(.chip) {
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .label {
    margin: 0;
    font-weight: var(--fw-medium);
    font-size: var(--fs-sm);
  }
  .two-col {
    display: grid;
    gap: var(--sp-4);
  }
  @media (min-width: 40rem) {
    .two-col {
      grid-template-columns: 1fr 1fr;
    }
  }
  .problem {
    color: var(--c-danger);
    font-size: var(--fs-sm);
  }
  .name {
    font-family: var(--font-serif);
  }
</style>
