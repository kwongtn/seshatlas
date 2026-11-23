<script lang="ts">
  // One incoming entry of an import check (ET, ADR-0117): what will happen to it, the choice (create, create with a new id, merge
  // into one of the person's entries, skip), the candidates the server found, where the two sides differ, and what it found.
  // The card holds no state of its own about the decision: it shows `view` and reports each change through `onpatch`.
  import {
    type EntitySuggestion,
    type TransferImportAction,
    type TransferImportEntity,
  } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Combobox from '../components/Combobox.svelte';
  import Icon from '../components/Icon.svelte';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import TransferIssueList from './TransferIssueList.svelte';

  export interface CardView {
    action: TransferImportAction;
    into: string | undefined;
    intoName: string | undefined;
    prefer: 'mine' | 'theirs';
    name: string | undefined;
  }
  export type CardPatch = Partial<CardView>;
  interface Props {
    entry: TransferImportEntity;
    view: CardView;
    onpatch: (patch: CardPatch) => void;
  }
  let { entry, view, onpatch }: Props = $props();

  const ACTIONS: readonly TransferImportAction[] = ['create', 'create_new_id', 'merge', 'skip'];
  let root = $state<HTMLElement>();
  let query = $state('');
  let suggestions = $state.raw<EntitySuggestion[]>([]);
  let searching = $state(false);

  // The entries to merge into are asked for only while this card is on "Merge into…" (a file can hold hundreds of cards).
  $effect(() => {
    if (view.action !== 'merge') return;
    const q = query.trim();
    const ctl = new AbortController();
    searching = true;
    const timer = setTimeout(async () => {
      try {
        const found = await call('GET /api/entity-suggestions', {
          query: q ? { q, limit: 8 } : { limit: 8 },
          signal: ctl.signal,
        });
        // A merge across kinds is refused by the server (TYPE_MISMATCH); the list does not offer it.
        suggestions = found.filter((s) => s.type === entry.type);
      } catch {
        // The picker is a convenience; the candidates above and the id the file came with still work.
      } finally {
        searching = false;
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  });

  // Entries of the person's own with the same name or alias, except the one already chosen.
  const candidates = $derived(entry.candidates.filter((c) => c.id !== view.into));
  // A pseudonym clash can only be settled by naming the entry something else (create and create-with-new-id take a name).
  const renaming = $derived(
    (view.action === 'create' || view.action === 'create_new_id') &&
      (view.name !== undefined ||
        entry.issues.some((i) => i.code === 'NAME_IS_PSEUDONYM' && i.severity === 'blocking')),
  );
  const adds = $derived(
    entry.counts.stories_added + entry.counts.aliases_added + entry.counts.links_added,
  );

  async function choose(action: string) {
    const next = action as TransferImportAction;
    onpatch(
      next === 'merge' ? { action: next } : { action: next, into: undefined, intoName: undefined },
    );
    await tick();
    if (next === 'merge') root?.querySelector<HTMLElement>('[role="combobox"]')?.focus();
  }

  async function mergeInto(id: string, name: string) {
    onpatch({ action: 'merge', into: id, intoName: name });
    await tick();
    // The suggestion that was clicked is gone from the list: keep the keyboard where it was.
    root?.querySelector<HTMLElement>('select')?.focus();
  }
</script>

<article class="card" bind:this={root} aria-labelledby="card-{entry.id}">
  <header>
    <h4 id="card-{entry.id}" class="serif">{entry.name}</h4>
    <Badge>{t('entities.type', { type: entry.type })}</Badge>
    <Badge tone="accent">{t('entities.transfer.import.role', { role: entry.role })}</Badge>
  </header>

  <Select
    label={t('entities.transfer.import.action', { name: entry.name })}
    value={view.action}
    options={ACTIONS.map((a) => ({ value: a, label: t(`entities.transfer.import.action.${a}`) }))}
    hint={t('entities.transfer.import.actionHelp', { action: view.action })}
    onchange={(e) => choose(e.currentTarget.value)}
  />

  {#if renaming}
    <TextInput
      label={t('entities.transfer.import.rename')}
      hint={t('entities.transfer.import.renameHint')}
      value={view.name ?? entry.name}
      autocomplete="off"
      maxlength={200}
      oninput={(e) => onpatch({ name: e.currentTarget.value })}
    />
  {/if}

  {#if view.action === 'merge'}
    <div class="merge">
      <Combobox
        label={t('entities.transfer.import.mergePick', { name: entry.name })}
        hint={view.into
          ? t('entities.transfer.import.mergePickHint')
          : `${t('entities.transfer.import.mergeTarget')} ${t('entities.transfer.import.mergePickHint')}`}
        items={suggestions}
        getKey={(s) => s.id}
        getLabel={(s) => s.name}
        score={() => 1}
        bind:query
        loading={searching}
        showAllWhenEmpty
        onselect={(s) => onpatch({ into: s.id, intoName: s.name })}
      />
      {#if view.into}
        <p class="into"><strong>{t('entities.transfer.import.mergeInto', { name: view.intoName ?? entry.merge_into?.name ?? '' })}</strong></p>
      {/if}
      <Segmented
        label={t('entities.transfer.import.prefer')}
        options={[
          { value: 'mine', label: t('entities.transfer.import.preferMine') },
          { value: 'theirs', label: t('entities.transfer.import.preferTheirs') },
        ]}
        value={view.prefer}
        onchange={(prefer) => onpatch({ prefer })}
      />
      <p class="meta">{t('entities.transfer.import.preferHelp')}</p>
      {#if view.prefer === 'theirs'}
        <p class="warn">
          <Icon name="alert" size={18} />
          <span>{t('entities.transfer.import.preferTheirsWarn')}</span>
        </p>
      {/if}
    </div>
  {/if}

  {#if candidates.length}
    <section class="candidates" aria-label={t('entities.transfer.import.candidates')}>
      <p class="meta">{t('entities.transfer.import.candidates')}</p>
      <ul>
        {#each candidates as c (c.id)}
          <li>
            <span class="serif">{c.name}</span>
            <Badge>{t('entities.type', { type: c.type })}</Badge>
            <Button
              size="sm"
              aria-label={t('entities.transfer.import.mergeThisNamed', { name: c.name })}
              onclick={() => mergeInto(c.id, c.name)}
            >
              {t('entities.transfer.import.mergeThis')}
            </Button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if entry.diffs.length}
    <section aria-label={t('entities.transfer.import.diffs')}>
      <p class="meta">{t('entities.transfer.import.diffs')}</p>
      <dl class="diffs">
        {#each entry.diffs as d (d.field)}
          <div>
            <dt>{t('entities.transfer.import.diffField', { field: d.field })}</dt>
            <dd>
              <span class="side"><span class="meta">{t('entities.transfer.import.mine')}</span> {d.mine ?? t('entities.transfer.import.empty')}</span>
              <span class="side"><span class="meta">{t('entities.transfer.import.theirs')}</span> {d.theirs ?? t('entities.transfer.import.empty')}</span>
            </dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}

  {#if adds > 0}
    <p class="meta">
      {t('entities.transfer.import.adds', {
        stories: entry.counts.stories_added,
        aliases: entry.counts.aliases_added,
        links: entry.counts.links_added,
      })}
    </p>
  {/if}

  {#if entry.issues.length}<TransferIssueList issues={entry.issues} />{/if}
</article>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  h4 {
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }
  .merge {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .into {
    overflow-wrap: anywhere;
  }
  .warn {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  .candidates ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin: var(--sp-1) 0 0;
    padding: 0;
    list-style: none;
  }
  .candidates li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .diffs {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: var(--sp-1) 0 0;
  }
  .diffs dt {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .diffs dd {
    display: grid;
    gap: var(--sp-1) var(--sp-4);
    margin: 0;
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  @media (min-width: 40rem) {
    .diffs dd {
      grid-template-columns: 1fr 1fr;
    }
  }
  .side {
    display: flex;
    flex-direction: column;
  }
</style>
