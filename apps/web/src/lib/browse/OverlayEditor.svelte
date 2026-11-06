<script lang="ts">
  // The person's own meaning for one card: a patch in the deck's personal overlay (SPEC §6.4), which
  // is always applied last. The route replaces the whole document, so this card's patch is merged into
  // the loaded one; other cards and position meanings are sent back untouched.
  import type { PersonalOverlay } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Field from '../components/Field.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { fieldErrors } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';

  interface Props {
    deckId: string;
    cardKey: string;
    cardName: string;
    orientations: readonly { key: string; label: string }[];
    /** The keywords as resolved now (personal layer included). */
    keywords: readonly string[];
    /** Locale for a first save (the person's first content locale). */
    locale: string;
    onsaved: () => void;
    oncancel: () => void;
  }
  let { deckId, cardKey, cardName, orientations, keywords, locale, onsaved, oncancel }: Props =
    $props();

  interface Draft {
    add: string[];
    remove: string[];
    text: string;
    by: Record<string, string>;
    notes: string;
  }

  const doc = resource((signal) =>
    call('GET /api/overlays/personal/:deck_id', { params: { deck_id: deckId }, signal }),
  );
  let draft = $state<Draft | null>(null);
  let keyword = $state('');
  let saving = $state(false);
  let failure = $state<unknown>(null);
  let errors = $state(new Map<string, string>());

  function toDraft(d: PersonalOverlay): Draft {
    const p = d.cards[cardKey] ?? {};
    return {
      add: [...(p.keywords_add ?? [])],
      remove: [...(p.keywords_remove ?? [])],
      text: p.text ?? '',
      by: Object.fromEntries(orientations.map((o) => [o.key, p.by_orientation?.[o.key] ?? ''])),
      notes: p.notes ?? '',
    };
  }

  $effect(() => {
    const d = doc.data;
    if (d) untrack(() => (draft = toDraft(d)));
  });

  const saved = $derived(doc.data?.cards[cardKey]);
  // Keywords from the deck and overlays: what is shown now, minus the person's own, plus those they hid.
  const builtIn = $derived([
    ...new Set([
      ...keywords.filter((k) => !saved?.keywords_add?.includes(k)),
      ...(saved?.keywords_remove ?? []),
    ]),
  ]);

  const err = (field: string) => errors.get(`cards/${cardKey}/${field}`);
  const keywordError = $derived(
    [...errors].find(([k]) => k.startsWith(`cards/${cardKey}/keywords`))?.[1],
  );

  function addKeyword() {
    const k = keyword.trim();
    if (draft && k && k.length <= 100 && !draft.add.includes(k)) draft.add.push(k);
    keyword = '';
  }

  const text = (v: string) => (v.trim() ? v : undefined);
  const list = (xs: readonly string[]) => (xs.length ? [...xs] : undefined);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    const d = doc.data;
    if (!d || !draft) return;
    const prev = d.cards[cardKey] ?? {};
    const by: Record<string, string> = { ...prev.by_orientation };
    for (const o of orientations) {
      const v = text(draft.by[o.key] ?? '');
      if (v) by[o.key] = v;
      else delete by[o.key];
    }
    const patch = {
      ...prev,
      keywords_add: list(draft.add),
      keywords_remove: list(draft.remove),
      text: text(draft.text),
      by_orientation: Object.keys(by).length ? by : undefined,
      notes: text(draft.notes),
    };
    const cards = { ...d.cards };
    // An emptied patch leaves the card out (JSON drops the undefined fields).
    if (Object.values(patch).some((v) => v !== undefined)) cards[cardKey] = patch;
    else delete cards[cardKey];
    saving = true;
    failure = null;
    errors = new Map();
    try {
      const next = await call('PUT /api/overlays/personal/:deck_id', {
        params: { deck_id: deckId },
        body: {
          locale: d.updated_at ? d.locale : locale,
          cards,
          position_meanings: d.position_meanings,
        },
      });
      doc.set(next);
      toasts.show(t('browse.overlay.saved'), { tone: 'success' });
      onsaved();
    } catch (err) {
      errors = fieldErrors(err);
      failure = err;
    } finally {
      saving = false;
    }
  }
</script>

{#if doc.error}
  <ErrorState error={doc.error} onretry={doc.retry} compact />
{:else if !draft}
  <Skeleton lines={4} />
{:else}
  <form class="stack" onsubmit={save} novalidate>
    <Field label={t('browse.overlay.keywordsAdd')} as="legend">
      {#snippet children()}
        {#if draft?.add.length}
          <ul class="chips">
            {#each draft.add as k (k)}
              <li><Chip label={k} tone="accent" onremove={() => draft && (draft.add = draft.add.filter((x) => x !== k))} /></li>
            {/each}
          </ul>
        {/if}
        <div class="add">
          <TextInput
            label={t('browse.overlay.keyword')}
            hideLabel
            bind:value={keyword}
            maxlength={100}
            autocomplete="off"
            error={keywordError}
            onkeydown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addKeyword();
              }
            }}
          />
          <Button icon="plus" onclick={addKeyword}>{t('common.add')}</Button>
        </div>
      {/snippet}
    </Field>

    {#if builtIn.length}
      <Field label={t('browse.overlay.keywordsHide')} hint={t('browse.overlay.keywordsHideHint')} as="legend">
        {#snippet children()}
          <div class="cluster">
            {#each builtIn as k (k)}
              <Chip
                label={k}
                pressed={draft?.remove.includes(k) ?? false}
                onclick={() => {
                  if (!draft) return;
                  draft.remove = draft.remove.includes(k) ? draft.remove.filter((x) => x !== k) : [...draft.remove, k];
                }}
              />
            {/each}
          </div>
        {/snippet}
      </Field>
    {/if}

    <TextArea
      label={t('browse.overlay.text')}
      hint={t('browse.overlay.textHint', { name: cardName })}
      bind:value={draft.text}
      error={err('text')}
      maxlength={20000}
      rows={4}
    />
    {#each orientations as o (o.key)}
      <TextArea
        label={t('browse.overlay.byOrientation', { label: o.label })}
        bind:value={() => draft?.by[o.key] ?? '', (v) => draft && (draft.by[o.key] = v)}
        error={err(`by_orientation/${o.key}`)}
        maxlength={20000}
        rows={3}
        optional
      />
    {/each}
    <TextArea
      label={t('browse.overlay.notes')}
      hint={t('browse.overlay.notesHint')}
      bind:value={draft.notes}
      error={err('notes')}
      maxlength={20000}
      rows={3}
      optional
    />

    {#if failure && errors.size === 0}<ErrorState error={failure} compact />{/if}
    <div class="cluster actions">
      <Button type="submit" variant="primary" loading={saving}>{t('common.save')}</Button>
      <Button variant="ghost" onclick={oncancel}>{t('common.cancel')}</Button>
    </div>
  </form>
{/if}

<style>
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .add {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
  }
  .add > :global(:first-child) {
    flex: 1;
  }
  .actions {
    justify-content: flex-start;
  }
</style>
