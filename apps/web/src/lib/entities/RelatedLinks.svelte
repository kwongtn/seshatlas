<script lang="ts">
  // Related entities (SPEC §5.9 links): both directions, each a link to the other page. This entry's
  // own (outgoing) links are edited as a whole list and saved with one PUT.
  import {
    type EntityDetail,
    type EntitySuggestion,
    type EntityView,
    isAppError,
  } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Combobox from '../components/Combobox.svelte';
  import IconButton from '../components/IconButton.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage, fieldErrors } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    entity: EntityView;
    related: EntityDetail['related'];
    readonly?: boolean;
    onsaved: () => void;
  }
  let { entity, related, readonly = false, onsaved }: Props = $props();

  interface Row {
    entity_id: string;
    name: string;
    relation: string;
    note: string;
  }
  let editing = $state(false);
  let rows = $state<Row[]>([]);
  let query = $state('');
  let suggestions = $state.raw<EntitySuggestion[]>([]);
  let chosen = $state.raw<EntitySuggestion | null>(null);
  let relation = $state('');
  let note = $state('');
  let addErrors = $state.raw(new Map<string, string>());
  let rowErrors = $state.raw(new Map<string, string>());
  let failure = $state.raw<unknown>(null);
  let busy = $state(false);
  let announce = $state('');
  let editor = $state<HTMLElement>();
  let editButton = $state<HTMLElement>();

  const nameOf = (id: string) =>
    related.find((r) => r.direction === 'outgoing' && r.entity.id === id)?.entity.name ??
    t('entities.related.unavailable');

  async function start() {
    rows = entity.links.map((l) => ({
      entity_id: l.entity_id,
      name: nameOf(l.entity_id),
      relation: l.relation,
      note: l.note ?? '',
    }));
    rowErrors = new Map();
    failure = null;
    editing = true;
    await tick();
    editor?.querySelector<HTMLElement>('input')?.focus();
  }

  async function stop() {
    editing = false;
    await tick();
    editButton?.querySelector('button')?.focus();
  }

  // Suggestions follow the typed text (debounced; the previous request is aborted).
  $effect(() => {
    const q = query.trim();
    if (!editing) return;
    if (chosen && q !== chosen.name) chosen = null;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await call('GET /api/entity-suggestions', {
          query: q ? { q, limit: 8 } : { limit: 8 },
          signal: ctrl.signal,
        });
        suggestions = found.filter((s) => s.id !== entity.id);
      } catch {
        // Suggestions are a convenience; the field still says nothing matched.
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  });

  function addRow() {
    const found = new Map<string, string>();
    if (!chosen) found.set('entity', t('entities.related.chooseFirst'));
    if (!relation.trim()) found.set('relation', t('entities.related.relationRequired'));
    addErrors = found;
    if (!chosen || found.size) return;
    rows.push({
      entity_id: chosen.id,
      name: chosen.name,
      relation: relation.trim(),
      note: note.trim(),
    });
    announce = t('entities.related.added', { name: chosen.name });
    query = '';
    relation = '';
    note = '';
    chosen = null;
  }

  async function save() {
    if (busy) return;
    rowErrors = new Map(
      rows.flatMap((r, i) =>
        r.relation.trim() ? [] : [[`links/${i}/relation`, t('entities.related.relationRequired')]],
      ),
    );
    failure = null;
    if (rowErrors.size) return;
    busy = true;
    try {
      await call('PUT /api/entities/:id/links', {
        params: { id: entity.id },
        body: {
          links: rows.map((r) => ({
            entity_id: r.entity_id,
            relation: r.relation.trim(),
            ...(r.note.trim() ? { note: r.note.trim() } : {}),
          })),
        },
      });
      announce = t('entities.related.saved');
      onsaved();
      await stop();
    } catch (error) {
      failure = error;
      const found = fieldErrors(error);
      for (const d of isAppError(error) ? error.errors : [])
        if (d.pointer && (d.code === 'LINK_SELF' || d.code === 'ENTITY_UNKNOWN'))
          found.set(
            d.pointer.replace(/^\/body\//, ''),
            t(d.code === 'LINK_SELF' ? 'entities.related.self' : 'entities.related.unknown'),
          );
      rowErrors = found;
    } finally {
      busy = false;
    }
  }
</script>

<section class="related" aria-labelledby="h-related">
  <div class="head">
    <h2 id="h-related">{t('entities.related.title')}</h2>
    {#if !readonly && !editing}
      <span bind:this={editButton}>
        <Button size="sm" icon="link" onclick={start}>{t('entities.related.edit')}</Button>
      </span>
    {/if}
  </div>

  {#if !editing}
    {#if related.length === 0}
      <p class="meta">{t('entities.related.empty')}</p>
    {:else}
      <ul class="list">
        {#each related as r, i (i)}
          <li>
            <p>
              {#if r.direction === 'outgoing'}
                <span class="rel">{r.relation}</span>
                <a class="serif" href={resolve('/entities/[id]', { id: r.entity.id })}>{r.entity.name}</a>
              {:else}
                <a class="serif" href={resolve('/entities/[id]', { id: r.entity.id })}>{r.entity.name}</a>
                <span class="rel">{t('entities.related.incoming', { relation: r.relation })}</span>
              {/if}
              <Badge>{t('entities.type', { type: r.entity.type })}</Badge>
            </p>
            {#if r.note}<p class="meta">{r.note}</p>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    <div class="editor" bind:this={editor} role="group" aria-label={t('entities.related.editorLabel', { name: entity.name })}>
      <p class="meta">{t('entities.related.editorLead', { name: entity.name })}</p>
      {#if rows.length}
        <ul class="rows">
          {#each rows as row, i (i)}
            <li class="row">
              <p class="target serif">{row.name}</p>
              <TextInput label={t('entities.related.relationFor', { name: row.name })} bind:value={row.relation} maxlength={100} error={rowErrors.get(`links/${i}/relation`) ?? rowErrors.get(`links/${i}/entity_id`)} />
              <TextInput label={t('entities.related.noteFor', { name: row.name })} optional maxlength={500} bind:value={row.note} error={rowErrors.get(`links/${i}/note`)} />
              <div class="rm">
                <IconButton icon="trash" label={t('entities.related.remove', { name: row.name })} onclick={() => rows.splice(i, 1)} />
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="meta">{t('entities.related.none')}</p>
      {/if}

      <fieldset class="add">
        <legend>{t('entities.related.addTitle')}</legend>
        <Combobox
          label={t('entities.related.target')}
          items={suggestions}
          getKey={(s) => s.id}
          getLabel={(s) => s.name}
          score={() => 1}
          bind:query
          hint={t('entities.related.targetHint')}
          error={addErrors.get('entity')}
          onselect={(s) => {
            chosen = s;
            query = s.name;
          }}
        >
          {#snippet option(s)}
            <span class="opt"><span class="serif">{s.name}</span> <span class="meta">{t('entities.type', { type: s.type })}{s.aliases.length ? ` · ${s.aliases.join(', ')}` : ''}</span></span>
          {/snippet}
        </Combobox>
        <TextInput label={t('entities.related.relation')} hint={t('entities.related.relationHint')} maxlength={100} bind:value={relation} error={addErrors.get('relation')} />
        <TextInput label={t('entities.related.note')} optional maxlength={500} bind:value={note} />
        <div><Button size="sm" icon="plus" onclick={addRow}>{t('entities.related.add')}</Button></div>
      </fieldset>

      {#if failure && !rowErrors.size}<p class="error" role="alert">{errorMessage(failure)}</p>{/if}
      <div class="cluster">
        <Button variant="primary" icon="check" loading={busy} onclick={save}>{t('entities.related.save')}</Button>
        <Button variant="ghost" onclick={stop}>{t('common.cancel')}</Button>
      </div>
    </div>
  {/if}
  <span class="visually-hidden" role="status">{announce}</span>
</section>

<style>
  .related {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .list,
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .list li {
    padding: var(--sp-2) 0;
    border-bottom: 1px solid var(--c-line);
  }
  .list p:first-child {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2);
  }
  .rel {
    color: var(--c-ink-muted);
  }
  .editor {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-1);
  }
  .row {
    display: grid;
    gap: var(--sp-2) var(--sp-3);
    padding-bottom: var(--sp-3);
    border-bottom: 1px solid var(--c-line);
  }
  @media (min-width: 48rem) {
    .row {
      grid-template-columns: 10rem 1fr 1fr auto;
      align-items: end;
    }
  }
  .target {
    align-self: center;
    font-size: var(--fs-md);
  }
  .add {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: var(--sp-3) var(--sp-4) var(--sp-4);
    border: 1px dashed var(--c-line-strong);
    border-radius: var(--r-md);
  }
  .add legend {
    padding: 0 var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .opt {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    align-items: baseline;
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
