<script lang="ts">
  // The timeline filter form (SPEC §8.5) in a sheet: edits a draft, "Show readings" applies it as one
  // navigation (one history entry). Nothing is pre-chosen: every control starts at "Any".
  import type {
    DeckDetail,
    DeckSummary,
    ReadingFilter,
    SpreadSummary,
    TagCount,
  } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import Combobox from '../components/Combobox.svelte';
  import Dialog from '../components/Dialog.svelte';
  import Field from '../components/Field.svelte';
  import Select from '../components/Select.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { type FilterDraft, fromDraft, toDraft } from './filters.js';

  interface Props {
    open: boolean;
    filter: ReadingFilter;
    tz: string;
    decks: readonly DeckSummary[] | undefined;
    spreads: readonly SpreadSummary[] | undefined;
    /** The default deck, for the card and orientation choices. */
    deck: DeckDetail | null | undefined;
    tags: readonly TagCount[] | undefined;
    tagsFailed: boolean;
    onapply: (filter: ReadingFilter) => void;
  }
  let {
    open = $bindable(),
    filter,
    tz,
    decks,
    spreads,
    deck,
    tags,
    tagsFailed,
    onapply,
  }: Props = $props();

  let draft = $state<FilterDraft>(untrack(() => toDraft(filter, tz)));
  let cardQuery = $state('');
  let tagQuery = $state('');
  let checked = $state(false);

  $effect(() => {
    if (!open) return;
    untrack(() => {
      draft = toDraft(filter, tz);
      checked = false;
    });
  });

  const any = $derived({ value: '', label: t('browse.filter.any') });
  const unique = (xs: readonly { id: string; name: string }[] | undefined) => [
    ...new Map((xs ?? []).map((x) => [x.id, { value: x.id, label: x.name }])).values(),
  ];
  const cards = $derived((deck?.cards ?? []).filter((c) => c.canonical));
  const cardName = (key: string) => cards.find((c) => c.canonical === key)?.name ?? key;
  const orientations = $derived(
    Object.entries(deck?.orientation_labels ?? {}).map(([value, label]) => ({ value, label })),
  );
  const querents = $derived([
    any,
    { value: 'self', label: t('browse.filter.querentSelf') },
    { value: 'anonymous', label: t('browse.filter.querentAnonymous') },
    ...(draft.querent && draft.querent !== 'self' && draft.querent !== 'anonymous'
      ? [{ value: draft.querent, label: t('browse.filter.querentEntity') }]
      : []),
  ]);
  const presence = (yes: string, no: string) => [
    any,
    { value: 'true', label: yes },
    { value: 'false', label: no },
  ];
  const OUTCOMES = ['happened', 'partly', 'did_not', 'unclear'] as const;
  const dateError = $derived(
    checked && draft.from && draft.to && draft.to < draft.from
      ? t('browse.filter.dateOrder')
      : undefined,
  );

  function addTag(name: string) {
    const tag = name.trim().toLowerCase();
    if (tag && !draft.tags.includes(tag) && tag.length <= 64) draft.tags.push(tag);
    tagQuery = '';
  }

  function apply() {
    checked = true;
    if (dateError) return;
    onapply(fromDraft(draft, filter, tz));
    open = false;
  }
</script>

<Dialog bind:open title={t('browse.filter.title')} variant="sheet">
  <div class="form stack">
    <Select
      label={t('browse.filter.kind')}
      options={[
        any,
        { value: 'reading', label: t('browse.kind', { kind: 'reading' }) },
        { value: 'daily_draw', label: t('browse.kind', { kind: 'daily_draw' }) },
        { value: 'session', label: t('browse.kind', { kind: 'session' }) },
      ]}
      bind:value={draft.kind}
    />
    <Switch label={t('browse.filter.incomplete')} bind:checked={draft.incomplete} />

    <div class="pair">
      <TextInput type="date" label={t('browse.filter.from')} bind:value={draft.from} max={draft.to || undefined} />
      <TextInput type="date" label={t('browse.filter.to')} bind:value={draft.to} min={draft.from || undefined} error={dateError} />
    </div>

    <Select label={t('browse.filter.deck')} options={[any, ...unique(decks)]} bind:value={draft.deck_id} />
    <Select label={t('browse.filter.spread')} options={[any, ...unique(spreads)]} bind:value={draft.spread_id} />

    <div class="stack tight">
      <Combobox
        label={t('browse.filter.card')}
        hint={t('browse.filter.cardHint')}
        items={cards}
        getKey={(c) => c.card_ref}
        getLabel={(c) => c.name}
        score={(q, c) => (Object.values(c.name_i18n).some((n) => n.toLowerCase().includes(q.toLowerCase())) ? 1 : 0)}
        bind:query={cardQuery}
        onselect={(c) => {
          if (c.canonical && !draft.canonical.includes(c.canonical)) draft.canonical.push(c.canonical);
          cardQuery = '';
        }}
      />
      {#if draft.canonical.length}
        <ul class="chips" aria-label={t('browse.filter.chosenCards')}>
          {#each draft.canonical as key (key)}
            <li><Chip label={cardName(key)} onremove={() => (draft.canonical = draft.canonical.filter((k) => k !== key))} /></li>
          {/each}
        </ul>
      {/if}
    </div>

    {#if orientations.length}
      <Select label={t('browse.filter.orientation')} options={[any, ...orientations]} bind:value={draft.orientation_key} />
    {/if}
    <Select label={t('browse.filter.querent')} options={querents} bind:value={draft.querent} />

    <div class="stack tight">
      <Combobox
        label={t('browse.filter.tags')}
        hint={tagsFailed ? t('browse.filter.tagsUnavailable') : t('browse.filter.tagsHint')}
        items={tags ?? []}
        getKey={(tag) => tag.name}
        getLabel={(tag) => tag.name}
        bind:query={tagQuery}
        onselect={(tag) => addTag(tag.name)}
        onfreetext={addTag}
      >
        {#snippet option(tag)}<span>{tag.name}</span><span class="meta">{tag.count}</span>{/snippet}
      </Combobox>
      {#if draft.tags.length}
        <ul class="chips" aria-label={t('browse.filter.chosenTags')}>
          {#each draft.tags as tag (tag)}
            <li><Chip label={tag} icon="tag" onremove={() => (draft.tags = draft.tags.filter((x) => x !== tag))} /></li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="pair">
      <Select
        label={t('browse.filter.photo')}
        options={presence(t('browse.filter.withPhoto'), t('browse.filter.withoutPhoto'))}
        bind:value={draft.has_photo}
      />
      <Select
        label={t('browse.filter.followup')}
        options={presence(t('browse.filter.withFollowup'), t('browse.filter.withoutFollowup'))}
        bind:value={draft.has_followup}
      />
    </div>

    <Field label={t('browse.filter.outcome')} hint={t('browse.filter.outcomeHint')} as="legend">
      {#snippet children()}
        <div class="cluster">
          {#each OUTCOMES as o (o)}
            <Chip
              label={t('browse.outcome', { outcome: o })}
              pressed={draft.outcome.includes(o)}
              onclick={() =>
                (draft.outcome = draft.outcome.includes(o) ? draft.outcome.filter((x) => x !== o) : [...draft.outcome, o])}
            />
          {/each}
        </div>
      {/snippet}
    </Field>

    <div class="pair">
      <Select
        label={t('browse.filter.author')}
        options={[
          any,
          { value: 'human', label: t('browse.filter.authorHuman') },
          { value: 'llm', label: t('browse.filter.authorLlm') },
        ]}
        bind:value={draft.author_type}
      />
      <TextInput label={t('browse.filter.provider')} bind:value={draft.provider} maxlength={64} autocomplete="off" />
    </div>
  </div>

  {#snippet footer()}
    <Button variant="ghost" onclick={() => (draft = toDraft({}, tz))}>{t('browse.filter.clear')}</Button>
    <Button variant="primary" onclick={apply}>{t('browse.filter.apply')}</Button>
  {/snippet}
</Dialog>

<style>
  .form {
    --stack-gap: var(--sp-4);
  }
  .tight {
    --stack-gap: var(--sp-2);
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--sp-4) var(--sp-3);
    align-items: start;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
