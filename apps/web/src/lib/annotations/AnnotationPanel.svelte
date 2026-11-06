<script lang="ts">
  // The person's own wording, note and review flag for one piece of pack content (ADR-0043), kept in the
  // database beside the pack, never in it. A disclosure, collapsed by default; the annotations load when it
  // is first opened. One annotation per language (or one for every language).
  import {
    ANNOTATION_LIMITS,
    type AnnotationKind,
    type AnnotationView,
    PACK_REF,
    type ReviewState,
  } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Icon from '../components/Icon.svelte';
  import Select from '../components/Select.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { fieldErrors } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { languageName } from '../llm/labels.js';
  import { toastUndo } from '../toast.svelte.js';

  interface Props {
    kind: AnnotationKind;
    packId: string;
    /** The item inside the pack; `-` for the pack itself. */
    refKey?: string;
    /** The name the page shows now: the pack's own wording unless the person's replaces it. */
    label?: string | null | undefined;
    /** Languages the item has text in. */
    locales: readonly string[];
    /** The language the person reads content in; preselected. */
    contentLocale: string;
    /** After a save, remove or undo, so the page can reload its own data. */
    onchange?: () => void;
    /** A one-line toggle that names the item (for rows in a table). */
    compact?: boolean;
  }
  let {
    kind,
    packId,
    refKey = PACK_REF,
    label,
    locales,
    contentLocale,
    onchange,
    compact = false,
  }: Props = $props();

  const uid = $props.id();
  const REVIEW: readonly ReviewState[] = ['none', 'needs_review', 'approved'];

  let open = $state(false);
  let items = $state.raw<AnnotationView[]>([]);
  let loaded = $state(false);
  let loadKey = $state('');
  let loadError = $state<unknown>(null);
  // '' = every language.
  let locale = $state(untrack(() => contentLocale));
  let name = $state('');
  let note = $state('');
  let review = $state<ReviewState>('none');
  let reviewNote = $state('');
  let busy = $state(false);
  let failure = $state<unknown>(null);
  let errors = $state(new Map<string, string>());
  let status = $state('');
  let announced = $state('');
  let nameInput = $state<HTMLInputElement>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const target = $derived(`${kind}\n${packId}\n${refKey}`);
  const current = $derived(items.find((a) => (a.locale ?? '') === locale));
  const empty = $derived(!name.trim() && !note.trim() && review === 'none' && !reviewNote.trim());
  // Nothing to save when everything is empty and nothing is stored yet.
  const canSave = $derived(!!current || !empty);
  // `label` is what the page shows now (maybe the person's wording); the stored annotation knows the pack's own.
  const packWording = $derived(items.find((a) => a.label)?.label ?? label);
  const localeOptions = $derived([
    ...[...new Set([contentLocale, ...(locales.length ? locales : ['en', 'zh-CN'])])].map(
      (tag) => ({
        value: tag,
        label: languageName(tag),
      }),
    ),
    { value: '', label: t('annotations.allLanguages') },
  ]);
  const reviewOptions = $derived(
    REVIEW.map((state) => ({ value: state, label: t('annotations.reviewState', { state }) })),
  );
  const toggleLabel = $derived(
    compact && label ? t('annotations.toggleFor', { label }) : t('annotations.toggle'),
  );

  async function load(mine: string) {
    loadKey = mine;
    loaded = false;
    loadError = null;
    items = [];
    try {
      const r = await call('GET /api/annotations', {
        query: { pack_id: packId, kind, ref: refKey },
      });
      if (loadKey !== mine) return;
      items = r.items;
      loaded = true;
    } catch (e) {
      if (loadKey === mine) loadError = e;
    }
  }

  $effect(() => {
    if (open && loadKey !== target) untrack(() => void load(target));
  });

  function fill(a: AnnotationView | undefined) {
    name = a?.name ?? '';
    note = a?.note ?? '';
    review = a?.review ?? 'none';
    reviewNote = a?.review_note ?? '';
    errors = new Map();
    failure = null;
  }
  // The form always shows the stored annotation of the chosen language.
  $effect(() => {
    const a = current;
    untrack(() => fill(a));
  });
  $effect(() => () => clearTimeout(timer));

  // The count is announced once typing pauses, not on every key.
  function announceLeft() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      announced = t('annotations.remaining', { count: ANNOTATION_LIMITS.note - note.length });
    }, 600);
  }

  const put = (a: AnnotationView) => (items = [...items.filter((x) => x.id !== a.id), a]);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    if (empty) return current ? remove() : undefined;
    busy = true;
    failure = null;
    errors = new Map();
    status = '';
    try {
      put(
        await call('PUT /api/annotations', {
          body: {
            kind,
            pack_id: packId,
            ref: refKey,
            locale: locale || null,
            name: name || null,
            note: note || null,
            review,
            review_note: reviewNote || null,
          },
        }),
      );
      status = t('annotations.saved');
      onchange?.();
    } catch (err) {
      errors = fieldErrors(err);
      failure = err;
    } finally {
      busy = false;
    }
  }

  async function remove() {
    const a = current;
    if (!a || busy) return;
    busy = true;
    failure = null;
    status = '';
    try {
      await call('DELETE /api/annotations/:id', { params: { id: a.id } });
      items = items.filter((x) => x.id !== a.id);
      onchange?.();
      toastUndo(t('annotations.removed'), () => undo(a.id));
      // The button that was pressed is gone: keep the keyboard in the form.
      await tick();
      nameInput?.focus();
    } catch (err) {
      failure = err;
    } finally {
      busy = false;
    }
  }

  async function undo(id: string) {
    put(await call('POST /api/annotations/:id/restore', { params: { id } }));
    status = t('annotations.restored');
    onchange?.();
    await tick();
    nameInput?.focus();
  }
</script>

<div class="annot" class:compact>
  <button
    type="button"
    class="toggle"
    aria-expanded={open}
    aria-controls="{uid}-body"
    onclick={() => (open = !open)}
  >
    <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} />
    <span>{toggleLabel}</span>
  </button>

  {#if open}
    <div id="{uid}-body" class="body">
      {#if loadError}
        <ErrorState error={loadError} compact onretry={() => (loadKey = '')} />
      {:else if !loaded}
        <Skeleton lines={3} />
      {:else}
        <form class="stack" onsubmit={save} novalidate>
          {#if packWording}<p class="pack">{t('annotations.packWording', { label: packWording })}</p>{/if}
          <Select
            label={t('annotations.language')}
            hint={t('annotations.languageHint', { all: locale === '' ? 'true' : 'false' })}
            bind:value={locale}
            options={localeOptions}
          />
          <TextInput
            label={t('annotations.name')}
            hint={t('annotations.nameHint')}
            bind:value={name}
            bind:element={nameInput}
            lang={locale || undefined}
            maxlength={ANNOTATION_LIMITS.name}
            autocomplete="off"
            error={errors.get('name')}
          />
          <TextArea
            label={t('annotations.note')}
            hint={t('annotations.noteHint')}
            bind:value={note}
            maxlength={ANNOTATION_LIMITS.note}
            rows={4}
            oninput={announceLeft}
            error={errors.get('note')}
          >
            {#snippet aside()}
              <span class="count"
                >{t('annotations.remaining', { count: ANNOTATION_LIMITS.note - note.length })}</span
              >
            {/snippet}
          </TextArea>
          <span class="visually-hidden" aria-live="polite" aria-atomic="true">{announced}</span>
          <Select
            label={t('annotations.reviewLabel')}
            bind:value={review}
            options={reviewOptions}
          />
          <TextInput
            label={t('annotations.reviewNote')}
            hint={t('annotations.reviewNoteHint')}
            bind:value={reviewNote}
            maxlength={ANNOTATION_LIMITS.review_note}
            autocomplete="off"
            error={errors.get('review_note')}
          />

          {#if failure && errors.size === 0}<ErrorState error={failure} compact />{/if}
          <div class="cluster actions">
            <Button type="submit" variant="primary" loading={busy} disabled={!canSave}>{t('common.save')}</Button>
            {#if current}
              <Button variant="ghost" icon="trash" onclick={remove}>{t('annotations.remove')}</Button>
            {/if}
          </div>
        </form>
      {/if}
      <p class="status" role="status" aria-live="polite">{status}</p>
    </div>
  {/if}
</div>

<style>
  .toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: 0 var(--sp-2);
    border: 0;
    border-radius: var(--r-md);
    background: none;
    color: var(--c-accent-strong);
    font: inherit;
    font-size: var(--fs-sm);
    text-align: start;
    cursor: pointer;
  }
  .toggle:hover {
    background: var(--c-paper-sunken);
  }
  .body {
    margin-top: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    max-width: 36rem;
  }
  .compact .body {
    min-width: min(18rem, 100%);
    padding: var(--sp-3);
  }
  .pack {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
    overflow-wrap: anywhere;
  }
  .count {
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  .actions {
    justify-content: flex-start;
  }
  .status {
    min-height: 1.5em;
    margin-top: var(--sp-2);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
