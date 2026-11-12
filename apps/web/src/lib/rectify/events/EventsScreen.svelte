<script lang="ts">
  // The Life events step of a case (MRE.6 B1, owner decision of 2026-11-12). The kinds of event are the soft questions of the active
  // pack, in the pack's order and words. Each kind takes several dated entries (two marriages, a mother's and a father's bereavement
  // are separate entries); an entry is an ordinary answer (`marriage#1`, `marriage#2`, ...) written through the case store, so it
  // autosaves with the quiet "Saved" of the frame. Removing an entry marks its answer cleared; Undo restores it (the server keeps five
  // states per answer). Skip, I don't know and Prefer not to say work as on the Questions step: the kind is left out of the comparison.
  import {
    type AnswerInput,
    type EventCategory,
    effectiveLocaleChain,
    type Question,
    resolveI18n,
  } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import Button from '../../components/Button.svelte';
  import ErrorState from '../../components/ErrorState.svelte';
  import Page from '../../components/Page.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { i18n, t } from '../../i18n/index.svelte.js';
  import { type CaseStore, useCaseStore } from '../case/store.svelte.js';
  import { LEAVE_STATES } from '../questions/questions.js';
  import { type RunStore, useRunStore } from '../run/run.svelte.js';
  import EntryForm from './EntryForm.svelte';
  import { draftOf, emptyDraft, entriesOf, eventKindsOf, freeKey, leftOf } from './events.js';

  interface Props {
    /** The `[id]` layout provides both; a test passes its own. */
    store?: CaseStore;
    run?: Pick<RunStore, 'pack' | 'blockedBy'>;
  }
  let { store = useCaseStore(), run = useRunStore() }: Props = $props();

  const uid = $props.id();
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const words = (q: Question) => resolveI18n(q.text, chain) ?? q.id;

  const view = $derived(store.case);
  const kinds = $derived(eventKindsOf(run.pack));
  const answerOf = (key: string) => store.answerOf(key);
  const total = $derived(kinds.reduce((n, k) => n + entriesOf(k, answerOf).length, 0));

  // The slot being filled or edited (one form at a time), and the entry just removed (for Undo).
  let open = $state<{ kind: EventCategory; key: string } | null>(null);
  let removed = $state<string | null>(null);

  const idOf = (id: EventCategory) => `${uid}-h-${id}`;
  /** After a save, cancel or removal the open form or the pressed button is gone, so focus goes to the heading of the kind. */
  async function toHeading(id: EventCategory) {
    await tick();
    document.getElementById(idOf(id))?.focus();
  }

  function save(kind: EventCategory, key: string, input: AnswerInput) {
    store.setAnswer(key, input);
    open = null;
    removed = null;
    void toHeading(kind);
  }
  function remove(kind: EventCategory, key: string) {
    store.setAnswer(key, { state: 'cleared' });
    open = null;
    removed = key;
    void toHeading(kind);
  }
  async function undo() {
    const key = removed;
    removed = null;
    if (key) await store.undo(key);
  }
  function leave(kind: EventCategory, key: string, state: (typeof LEAVE_STATES)[number]) {
    store.setAnswer(key, { state });
    removed = null;
    void toHeading(kind);
  }
  function reopen(kind: EventCategory, key: string) {
    store.setAnswer(key, { state: 'cleared' });
    void toHeading(kind);
  }
  function close(kind: EventCategory) {
    open = null;
    void toHeading(kind);
  }
  function openForm(kind: EventCategory, key: string) {
    open = { kind, key };
    removed = null;
  }
</script>

<Page title={t('rectify.ev.title')} lead={t('rectify.ev.lead')} width="narrow">
  <div class="screen" data-screen="events">
    {#if store.loadError}
      <ErrorState error={store.loadError} title={t('rectify.ev.loadFailed')} />
    {:else if !view || (!run.pack && run.blockedBy !== 'no_pack')}
      <Skeleton lines={6} />
    {:else if !run.pack}
      <p role="status">{t('rectify.ev.noPack')}</p>
    {:else if kinds.length === 0}
      <p role="status">{t('rectify.ev.noKinds')}</p>
    {:else}
      <section class="part" aria-labelledby="{uid}-how">
        <h2 id="{uid}-how">{t('rectify.ev.how.title')}</h2>
        <p>{t('rectify.ev.how.arithmetic')}</p>
        <p>{t('rectify.ev.how.guess')}</p>
        <p>{t('rectify.ev.how.leave')}</p>
        <p>{t('rectify.ev.how.private')}</p>
        {#if !store.settings?.soft.enabled}
          <p>
            {t('rectify.ev.softOff')}
            <a href={resolve('/rectify/[id]/setup', { id: store.id })}>{t('rectify.ev.softOffLink')}</a>
          </p>
        {/if}
      </section>

      <div class="status" role="status" data-count={total}>
        <p>{t('rectify.ev.count', { n: total })}</p>
        {#if removed}
          <p>
            {t('rectify.ev.removed')}
            <Button size="sm" variant="ghost" onclick={() => void undo()}>{t('rectify.ev.undo')}</Button>
          </p>
        {/if}
      </div>

      {#each kinds as kind (kind.id)}
        {@const what = words(kind.question)}
        {@const entries = entriesOf(kind, answerOf)}
        {@const left = entries.length === 0 ? leftOf(kind, answerOf) : null}
        {@const free = freeKey(kind, answerOf)}
        {@const adding = open?.kind === kind.id && open.key === free}
        <section class="part" aria-labelledby={idOf(kind.id)} data-kind={kind.id}>
          <h2 id={idOf(kind.id)} tabindex="-1">{what}</h2>

          {#if entries.length > 0}
            <ul class="entries">
              {#each entries as e, i (e.key)}
                <li data-entry={e.key}>
                  {#if open?.key === e.key}
                    <EntryForm
                      category={kind.id}
                      legend={t('rectify.ev.form.edit', { n: i + 1 })}
                      initial={draftOf(e)}
                      onsave={(input) => save(kind.id, e.key, input)}
                      oncancel={() => close(kind.id)}
                    />
                  {:else}
                    <p>
                      {t('rectify.ev.entry', {
                        date: e.date,
                        exact: t('rectify.ev.precision', { id: e.precision }),
                        sure: t('rectify.ev.confidence', { id: e.confidence ?? 'think_so' }),
                      })}
                    </p>
                    {#if e.note}<p class="meta">{e.note}</p>{/if}
                    <div class="actions">
                      <Button
                        size="sm"
                        aria-label={t('rectify.ev.editNamed', { n: i + 1, what })}
                        onclick={() => openForm(kind.id, e.key)}
                      >
                        {t('rectify.ev.edit')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t('rectify.ev.removeNamed', { n: i + 1, what })}
                        onclick={() => remove(kind.id, e.key)}
                      >
                        {t('rectify.ev.remove')}
                      </Button>
                    </div>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}

          {#if left}
            <p class="meta">{t('rectify.ev.left', { state: left.state })}</p>
          {/if}

          {#if adding && free}
            <EntryForm
              category={kind.id}
              legend={t('rectify.ev.form.new')}
              initial={emptyDraft()}
              onsave={(input) => save(kind.id, free, input)}
              oncancel={() => close(kind.id)}
            />
          {:else if free}
            <div class="actions">
              <Button
                size="sm"
                variant={entries.length === 0 ? 'secondary' : 'ghost'}
                aria-label={t('rectify.ev.addNamed', { what })}
                onclick={() => openForm(kind.id, free)}
              >
                {t('rectify.ev.add')}
              </Button>
              {#if entries.length === 0 && !left}
                {#each LEAVE_STATES as state (state)}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('rectify.ev.leaveNamed', { state, what })}
                    onclick={() => leave(kind.id, free, state)}
                  >
                    {t(`rectify.ev.leave.${state}`)}
                  </Button>
                {/each}
              {:else if left}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('rectify.ev.reopenNamed', { what })}
                  onclick={() => reopen(kind.id, left.key)}
                >
                  {t('rectify.ev.reopen')}
                </Button>
              {/if}
            </div>
          {:else}
            <p class="meta">{t('rectify.ev.full', { n: kind.keys.length })}</p>
          {/if}
        </section>
      {/each}
    {/if}
  </div>
</Page>

<style>
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding-block-end: var(--sp-6);
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  h2 {
    margin: 0;
    font-size: var(--fs-md, 1rem);
  }
  h2:focus-visible {
    outline: 2px solid var(--c-focus, var(--c-accent));
    outline-offset: 2px;
  }
  p {
    margin: 0;
  }
  .status {
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-weight: var(--fw-semibold);
  }
  .entries {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .entries li {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding-block-end: var(--sp-3);
    border-block-end: 1px solid var(--c-line);
  }
  .entries li:last-child {
    padding-block-end: 0;
    border-block-end: 0;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  a {
    color: var(--c-accent);
  }
</style>
