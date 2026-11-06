<script lang="ts">
  // The statistics filter form in a sheet: edits a draft, "Show statistics" applies it as one
  // navigation (one history entry). Nothing is pre-chosen: every control starts at "Any"; the roles
  // start at the server's default (spread positions only).
  import type { DeckSummary, TagCount } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import Combobox from '../components/Combobox.svelte';
  import Dialog from '../components/Dialog.svelte';
  import Field from '../components/Field.svelte';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import QuerentFilter from './QuerentFilter.svelte';
  import { fromDraft, ROLES, type StatsDraft, type StatsParams, toDraft } from './query.js';

  interface Props {
    open: boolean;
    query: StatsParams;
    tz: string;
    decks: readonly DeckSummary[] | undefined;
    tags: readonly TagCount[] | undefined;
    tagsFailed: boolean;
    onapply: (query: StatsParams) => void;
  }
  let { open = $bindable(), query, tz, decks, tags, tagsFailed, onapply }: Props = $props();

  let draft = $state<StatsDraft>(untrack(() => toDraft(query, tz)));
  let tagQuery = $state('');
  let checked = $state(false);

  $effect(() => {
    if (!open) return;
    untrack(() => {
      draft = toDraft(query, tz);
      tagQuery = '';
      checked = false;
    });
  });

  const any = $derived({ value: '', label: t('browse.filter.any') });
  const methods = $derived(
    [...new Set((decks ?? []).map((d) => d.system))].map((method) => ({
      value: method,
      label: t('stats.method', { method }),
    })),
  );
  const deckOptions = $derived([
    ...new Map((decks ?? []).map((d) => [d.id, { value: d.id, label: d.name }])).values(),
  ]);
  const dateError = $derived(
    checked && draft.from && draft.to && draft.to < draft.from
      ? t('browse.filter.dateOrder')
      : undefined,
  );
  const rolesError = $derived(
    checked && draft.roles.length === 0 ? t('stats.filter.rolesRequired') : undefined,
  );

  function addTag(name: string) {
    const tag = name.trim().toLowerCase();
    if (tag && !draft.tags.includes(tag) && tag.length <= 64) draft.tags.push(tag);
    tagQuery = '';
  }

  function apply() {
    checked = true;
    if (dateError || rolesError) return;
    onapply(fromDraft(draft, query, tz));
    open = false;
  }
</script>

<Dialog bind:open title={t('stats.filter.title')} variant="sheet">
  <div class="form stack">
    <div class="pair">
      <TextInput type="date" label={t('browse.filter.from')} bind:value={draft.from} max={draft.to || undefined} />
      <TextInput type="date" label={t('browse.filter.to')} bind:value={draft.to} min={draft.from || undefined} error={dateError} />
    </div>

    <div class="pair">
      <Select label={t('stats.filter.method')} options={[any, ...methods]} bind:value={draft.method} />
      <Select label={t('browse.filter.deck')} options={[any, ...deckOptions]} bind:value={draft.deck} />
    </div>
    <QuerentFilter bind:value={draft.querent} active={open} />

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

    <Field label={t('stats.filter.roles')} hint={t('stats.filter.rolesHint')} error={rolesError} as="legend">
      {#snippet children()}
        <div class="cluster">
          {#each ROLES as role (role)}
            <Chip
              label={t('stats.role', { role })}
              pressed={draft.roles.includes(role)}
              onclick={() =>
                (draft.roles = draft.roles.includes(role) ? draft.roles.filter((x) => x !== role) : [...draft.roles, role])}
            />
          {/each}
        </div>
      {/snippet}
    </Field>

    <Segmented
      label={t('stats.filter.granularity')}
      options={[
        { value: 'month', label: t('stats.granularity', { granularity: 'month' }) },
        { value: 'iso_week', label: t('stats.granularity', { granularity: 'iso_week' }) },
      ]}
      bind:value={draft.granularity}
    />
  </div>

  {#snippet footer()}
    <Button variant="ghost" onclick={() => (draft = toDraft({ granularity: 'month' }, tz))}>{t('browse.filter.clear')}</Button>
    <Button variant="primary" onclick={apply}>{t('stats.filter.apply')}</Button>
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
