<script lang="ts">
  // The stories timeline (SPEC §9): dated notes, newest date first, added, edited and deleted here.
  // A delete is soft with Undo; trashed stories go for good only when the entity is purged.
  import type { CreateStory, EntityStoryView } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { formatDate } from '../llm/labels.js';
  import Markdown from '../llm/Markdown.svelte';
  import { toasts, toastUndo } from '../toast.svelte.js';
  import StoryForm from './StoryForm.svelte';

  interface Props {
    entityId: string;
    stories: readonly EntityStoryView[];
    tz: string;
    /** In the trash: read only. */
    readonly?: boolean;
    onchange: () => void;
  }
  let { entityId, stories, tz, readonly = false, onchange }: Props = $props();

  let adding = $state(false);
  let editing = $state<string | null>(null);
  let heading = $state<HTMLElement>();

  async function add(body: CreateStory) {
    await call('POST /api/entities/:id/stories', { params: { id: entityId }, body });
    toasts.show(t('entities.story.added'), { tone: 'success' });
    onchange();
  }

  async function save(id: string, body: CreateStory) {
    await call('PATCH /api/stories/:id', { params: { id }, body });
    editing = null;
    onchange();
  }

  async function remove(s: EntityStoryView) {
    try {
      await call('DELETE /api/stories/:id', { params: { id: s.id } });
      onchange();
      toastUndo(
        t('entities.story.deleted'),
        async () => {
          await call('POST /api/stories/:id/restore', { params: { id: s.id } });
          onchange();
        },
        t('entities.story.restored'),
      );
      await tick();
      heading?.focus();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    }
  }
</script>

<section class="stories" aria-labelledby="h-stories">
  <div class="head">
    <h2 id="h-stories" tabindex="-1" bind:this={heading}>{t('entities.story.title')}</h2>
    {#if !readonly && !adding}
      <Button size="sm" icon="plus" onclick={() => (adding = true)}>{t('entities.story.add')}</Button>
    {/if}
  </div>

  {#if adding && !readonly}
    <div class="card" role="group" aria-label={t('entities.story.add')}>
      <StoryForm {tz} submitLabel={t('entities.story.addSubmit')} onsave={add} oncancel={() => (adding = false)} />
    </div>
  {/if}

  {#if stories.length === 0}
    <EmptyState compact icon="calendar" title={t('entities.story.emptyTitle')} body={t('entities.story.emptyBody')} />
  {:else}
    <ol class="timeline">
      {#each stories as s (s.id)}
        {@const when = formatDate(s.date)}
        <li>
          {#if editing === s.id}
            <div class="card" role="group" aria-label={t('entities.story.editNamed', { date: when })}>
              <StoryForm story={s} {tz} submitLabel={t('entities.story.save')} onsave={(body) => save(s.id, body)} oncancel={() => (editing = null)} />
            </div>
          {:else}
            <article aria-labelledby="st-{s.id}">
              <h3 id="st-{s.id}" class="when"><time datetime={s.date}>{when}</time></h3>
              <div class="text"><Markdown source={s.text} headingOffset={3} /></div>
              {#if s.tags.length}
                <div class="cluster">{#each s.tags as tag (tag)}<Badge icon="tag">{tag}</Badge>{/each}</div>
              {/if}
              {#if !readonly}
                <div class="cluster acts">
                  <Button size="sm" variant="ghost" icon="edit" aria-label={t('entities.story.editNamed', { date: when })} onclick={() => (editing = s.id)}>{t('common.edit')}</Button>
                  <Button size="sm" variant="ghost" icon="trash" aria-label={t('entities.story.deleteNamed', { date: when })} onclick={() => remove(s)}>{t('common.delete')}</Button>
                </div>
              {/if}
            </article>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  .stories {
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
  .card {
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-1);
  }
  .timeline {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .timeline > li {
    position: relative;
    padding: var(--sp-3) 0 var(--sp-4) var(--sp-5);
    border-inline-start: 2px solid var(--c-line);
  }
  /* A dot on the line for each dated story. */
  .timeline > li::before {
    content: '';
    position: absolute;
    inset-inline-start: -6px;
    top: calc(var(--sp-3) + 0.45em);
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--c-paper);
    border: 2px solid var(--c-accent);
  }
  article {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .when {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--c-ink-muted);
    letter-spacing: 0.02em;
  }
  .text {
    max-width: var(--measure);
  }
  .acts {
    margin-inline-start: calc(-1 * var(--sp-2));
  }
</style>
