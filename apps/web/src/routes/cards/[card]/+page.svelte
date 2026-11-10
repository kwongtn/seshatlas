<script lang="ts">
  // Card page (SPEC §8.5): the card, its resolved meaning with where each part came from, the
  // person's own meaning (personal overlay), and every reading that contains it. The param is a
  // canonical key (`tarot:cups:03`) or a card ref (`rws-1909/cups-03`); `?deck` and `?orientation`
  // choose the deck version and the orientation whose meaning is shown.

  import { preferredLocale } from '@seshatlas/core';
  import { tick } from 'svelte';
  import AnnotationPanel from '#lib/annotations/AnnotationPanel.svelte';
  import { contentLocale, loadFlags, NO_FLAGS } from '#lib/annotations/flags.js';
  import ReviewBadge from '#lib/annotations/ReviewBadge.svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import { cardHref, deckHref, packId } from '#lib/browse/links.js';
  import { layerLabel, untranslated } from '#lib/browse/meaning.js';
  import OverlayEditor from '#lib/browse/OverlayEditor.svelte';
  import Provenance from '#lib/browse/Provenance.svelte';
  import ReadingList from '#lib/browse/ReadingList.svelte';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import Background from '#lib/help/Background.svelte';
  import Hint from '#lib/help/Hint.svelte';
  import { CANONICAL_SCOPE, DECK_TERMS, TAROT_ORIENTATION_TERMS } from '#lib/help/tradition.js';
  import { t } from '#lib/i18n/index.svelte.js';
  import CardFace from '#lib/reading/CardFace.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  void settings.load().catch(() => {});

  const key = $derived(page.params.card ?? '');
  const deck = $derived(page.url.searchParams.get('deck') ?? undefined);
  const orientation = $derived(page.url.searchParams.get('orientation') ?? undefined);

  const r = resource((signal) =>
    call('GET /api/cards/:card', { params: { card: key }, query: { deck, orientation }, signal }),
  );
  const data = $derived(r.data);
  const meaning = $derived(data?.meaning);
  // The language this person reads cards in (card language, else interface language; ADR-0020).
  const chain = $derived(settings.current ? [preferredLocale(settings.current)] : []);
  const labelOf = (k: string) => data?.orientations.find((o) => o.key === k)?.label ?? k;
  const shownOrientation = $derived(
    meaning ? (meaning.orientation_text_key ?? meaning.orientation_key) : 'upright',
  );
  const hasMeaning = $derived(
    !!meaning &&
      (meaning.keywords.length > 0 ||
        !!meaning.text ||
        !!meaning.orientation_text ||
        !!meaning.position_text ||
        meaning.notes.length > 0),
  );

  // Tradition terms (ADR-0084): the words of a tarot card's orientation heading. Another deck's labels are its own words.
  const orientationTerm = $derived(
    data?.card.canonical?.startsWith('tarot:')
      ? TAROT_ORIENTATION_TERMS[shownOrientation]
      : undefined,
  );

  // Background (ADR-0086): the guide scope of a card is its tradition, which the canonical key's prefix names (`rune`, `playing`: not always the
  // scope itself, see CANONICAL_SCOPE; a card with no canonical key has no tradition to ask). The entries are about the card, and about the group
  // it sits in when a guide wrote one for that term (the major arcana, a suit).
  const scope = $derived(CANONICAL_SCOPE[data?.card.canonical?.split(':')[0] ?? '']);
  const groupTerm = $derived(
    scope && data
      ? data.card.arcana === 'major'
        ? DECK_TERMS[scope]?.major
        : data.card.suit
          ? DECK_TERMS[scope]?.suit
          : undefined
      : undefined,
  );

  let editing = $state(false);
  const deckId = $derived(data ? packId(data.deck.ref) : '');
  const flags = resource((signal) =>
    deckId ? loadFlags(deckId, signal) : Promise.resolve(NO_FLAGS),
  );

  function chooseOrientation(o: string) {
    void goto(cardHref(key, { deck, orientation: o }), { replace: true, reset: false });
  }

  async function closeEditor() {
    editing = false;
    await tick();
    document.getElementById('edit-own')?.focus();
  }
</script>

{#snippet flaggedBadge()}<ReviewBadge />{/snippet}

<!-- A part's heading with an optional (i) beside it, in a row that takes the heading's own place (the mode off changes nothing). -->
{#snippet partHead(text: string, term?: string)}
  <div class="part-head">
    <h3 class="part-h">{text}</h3>
    {#if term}<Hint {term} />{/if}
  </div>
{/snippet}

<Page
  title={data?.card.name ?? t('browse.card.title')}
  eyebrow={data?.deck.name}
  width="normal"
  {...data && flags.data?.isFlagged('card', data.card.key) ? { actions: flaggedBadge } : {}}
>
  {#if r.error}
    <ErrorState error={r.error} onretry={r.retry} />
  {:else if !data || !meaning}
    <div class="top">
      <Skeleton height="346px" width="200px" radius="var(--r-card)" />
      <Skeleton lines={6} />
    </div>
  {:else}
    <div class="top" aria-busy={r.loading}>
      <div class="face">
        <CardFace card={data.card} width={200} rotation={meaning.orientation_key === 'reversed' ? 180 : 0} />
        <a class="deck-link" href={deckHref(data.deck.ref)}>{t('browse.card.allCards', { deck: data.deck.name })}</a>
      </div>

      <section class="meaning" aria-labelledby="meaning-h">
        <Titled term="app:meaning-layers">
          <h2 id="meaning-h" class="section-h">{t('browse.meaning.title')}</h2>
        </Titled>
        {#if data.orientations.length > 1}
          <Segmented
            label={t('browse.card.orientation')}
            size="sm"
            options={data.orientations.map((o) => ({
              value: o.key,
              label: t('browse.card.orientationCount', { label: o.label ?? o.key, count: o.count }),
            }))}
            value={meaning.orientation_key}
            onchange={chooseOrientation}
          />
        {/if}

        {#if untranslated(meaning, chain)}
          <p class="note" role="note">{t('browse.meaning.untranslated')}</p>
        {/if}

        {#if !hasMeaning}
          <EmptyState compact title={t('browse.meaning.empty')} body={t('browse.meaning.emptyBody')} />
        {/if}

        {#if meaning.keywords.length}
          <div class="part">
            {@render partHead(t('browse.meaning.keywords'), 'tarot:keywords')}
            <ul class="keywords">
              {#each meaning.keywords as k (k)}<li><Badge>{k}</Badge></li>{/each}
            </ul>
            <Provenance {meaning} field="keywords" />
          </div>
        {/if}
        {#if meaning.text}
          <div class="part">
            <h3 class="part-h">{t('browse.meaning.general')}</h3>
            <p class="prose">{meaning.text}</p>
            <Provenance {meaning} field="text" />
          </div>
        {/if}
        {#if meaning.orientation_text}
          <div class="part">
            {@render partHead(labelOf(shownOrientation), orientationTerm)}
            <p class="prose">{meaning.orientation_text}</p>
            <Provenance {meaning} field="orientation_text" />
          </div>
        {/if}
        {#if meaning.position_text}
          <div class="part">
            <h3 class="part-h">{t('browse.meaning.position')}</h3>
            <p class="prose">{meaning.position_text}</p>
            <Provenance {meaning} field="position_text" />
          </div>
        {/if}
        {#if meaning.notes.length}
          <div class="part">
            <h3 class="part-h">{t('browse.meaning.notes')}</h3>
            <ul class="notes">
              {#each meaning.notes as note, i (i)}
                <li>
                  <p class="prose">{note.text}</p>
                  <p class="meta">
                    {layerLabel(note.layer)}{#if note.date}<span aria-hidden="true"> · </span><time datetime={note.date}>{note.date}</time>{/if}
                  </p>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </section>
    </div>

    {#if scope}
      <Background
        {scope}
        target={[
          { kind: 'card', deck: deckId, key: data.card.key },
          ...(groupTerm ? [{ kind: 'term' as const, id: groupTerm }] : []),
        ]}
      />
    {/if}

    <section class="own" aria-labelledby="own-h">
      <div class="own-head">
        <h2 id="own-h" class="section-h">{t('browse.overlay.title')}</h2>
        {#if !editing}
          <Button id="edit-own" icon="edit" onclick={() => (editing = true)}>{t('browse.overlay.edit')}</Button>
        {/if}
      </div>
      <p class="meta">{t('browse.overlay.lead')}</p>
      {#if editing}
        <OverlayEditor
          deckId={packId(data.deck.ref)}
          cardKey={data.card.key}
          cardName={data.card.name}
          orientations={data.orientations.map((o) => ({ key: o.key, label: o.label ?? o.key }))}
          keywords={meaning.keywords}
          locale={chain[0] ?? 'en'}
          onsaved={() => {
            r.retry();
            void closeEditor();
          }}
          oncancel={closeEditor}
        />
      {/if}
    </section>

    <section class="own" aria-labelledby="wording-h">
      <h2 id="wording-h" class="section-h">{t('annotations.section')}</h2>
      <p class="meta">{t('annotations.lead')}</p>
      <AnnotationPanel
        kind="card"
        packId={deckId}
        refKey={data.card.key}
        label={data.card.name}
        locales={Object.keys(data.card.name_i18n)}
        contentLocale={contentLocale()}
        onchange={() => {
          r.retry();
          flags.retry();
        }}
      />
    </section>

    <section class="readings" aria-labelledby="cr-h">
      <h2 id="cr-h" class="section-h">{t('browse.card.readings', { count: data.total })}</h2>
      {#if data.readings.items.length}
        <ReadingList
          first={data.readings}
          more={(cursor) =>
            call('GET /api/cards/:card', { params: { card: key }, query: { deck, orientation, cursor } }).then((p) => p.readings)}
        />
      {:else}
        <EmptyState compact title={t('browse.card.noReadings')} body={t('browse.card.noReadingsBody')} />
      {/if}
    </section>
  {/if}
</Page>

<style>
  .top {
    display: grid;
    gap: var(--sp-5);
  }
  @media (min-width: 44rem) {
    .top {
      grid-template-columns: auto 1fr;
      align-items: start;
    }
  }
  .top[aria-busy='true'] {
    opacity: 0.7;
  }
  .face {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3);
  }
  .deck-link {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    font-size: var(--fs-sm);
  }
  .meaning {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .section-h {
    font-size: var(--fs-lg);
  }

  .part-head {
    display: flex;
    align-items: center;
    column-gap: var(--sp-1);
    margin-bottom: var(--sp-1);
  }
  .part-head .part-h {
    margin: 0;
  }
  .part-h {
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.02em;
    color: var(--c-ink-muted);
    margin-bottom: var(--sp-1);
  }
  .prose {
    max-width: var(--measure);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .keywords,
  .notes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .notes {
    flex-direction: column;
    gap: var(--sp-3);
  }
  .note {
    padding: var(--sp-3) var(--sp-4);
    border-left: 3px solid var(--c-line-strong);
    background: var(--c-paper-sunken);
    border-radius: var(--r-sm);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .own,
  .readings {
    margin-top: var(--sp-7);
  }
  .own {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-5);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
  }
  .own-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }
</style>
