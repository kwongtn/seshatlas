<script lang="ts">
  // A deck: its cards grouped by arcana and suit (each opens its card page), how orientation is
  // recorded, and where the pack comes from and under which licence.
  import type { CardView } from '@seshatlas/core';
  import AnnotationPanel from '#lib/annotations/AnnotationPanel.svelte';
  import { contentLocale, loadFlags, NO_FLAGS } from '#lib/annotations/flags.js';
  import ReviewBadge from '#lib/annotations/ReviewBadge.svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import { cardHref, packId } from '#lib/browse/links.js';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import Background from '#lib/help/Background.svelte';
  import Hint from '#lib/help/Hint.svelte';
  import { DECK_TERMS, wordTerm } from '#lib/help/tradition.js';
  import { t } from '#lib/i18n/index.svelte.js';
  import CardFace from '#lib/reading/CardFace.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const ref = $derived(page.params.ref ?? '');
  const r = resource((signal) => call('GET /api/decks/:ref', { params: { ref }, signal }));
  const d = $derived(r.data);
  void settings.load().catch(() => {});
  const deckId = $derived(d ? packId(d.ref) : '');
  const flags = resource((signal) =>
    deckId ? loadFlags(deckId, signal) : Promise.resolve(NO_FLAGS),
  );

  const groups = $derived.by(() => {
    const out = new Map<string, { title: string; cards: CardView[] }>();
    for (const c of d?.cards ?? []) {
      const id = c.arcana === 'major' ? 'major' : c.suit ? `suit:${c.suit}` : 'other';
      const title =
        id === 'major'
          ? t('browse.deck.major')
          : c.suit
            ? (d?.suit_names[c.suit] ?? c.suit)
            : t('browse.deck.cards');
      const g = out.get(id) ?? { title, cards: [] };
      g.cards.push(c);
      out.set(id, g);
    }
    return [...out].map(([id, g]) => ({ id, ...g }));
  });
  const label = (key: string) => d?.orientation_labels[key] ?? key;

  // Tradition terms (ADR-0084), by the deck's system: only where the screen shows the word. The suit group headings are suit names, and the
  // (i) sits on the first of them.
  const words = $derived(d ? DECK_TERMS[d.system] : undefined);
  const leadTerm = $derived(wordTerm(words?.lead, d?.description));
  const reversedTerm = $derived(wordTerm(words?.reversed, label('reversed')));
  const firstSuit = $derived(groups.find((g) => g.id.startsWith('suit:'))?.id);
  const groupTerm = (id: string) =>
    id === 'major' ? words?.major : id === firstSuit ? words?.suit : undefined;
  // Background (ADR-0086): entries about the deck, and about the group terms the deck page shows (the major arcana, the suits).
  const aboutTerms = $derived(
    [
      words?.major && groups.some((g) => g.id === 'major') ? words.major : undefined,
      firstSuit ? words?.suit : undefined,
    ]
      .filter((x): x is string => !!x)
      .map((id) => ({ kind: 'term' as const, id })),
  );
</script>

{#snippet flaggedBadge()}<ReviewBadge />{/snippet}

<Page
  {...d && flags.data?.isFlagged('deck', '-') ? { actions: flaggedBadge } : {}}
  title={d?.name ?? t('browse.deck.title')}
  eyebrow={d ? t('browse.deck.eyebrow', { version: d.version, system: d.system }) : undefined}
  lead={d?.description ?? undefined}
  help={leadTerm}
>
  <p class="back"><a href={resolve('/library')}>{t('browse.library.back')}</a></p>
  {#if r.error}
    <ErrorState error={r.error} onretry={r.retry} />
  {:else if !d}
    <Skeleton lines={8} />
  {:else}
    <dl class="facts">
      <div>
        <dt>{t('browse.deck.cardCount')}</dt>
        <dd>{d.card_count}</dd>
      </div>
      <div>
        <dt>{t('browse.deck.orientation')} <Hint term="app:orientation" /></dt>
        <dd>
          {t('browse.orientationType', { type: d.orientation_model.type })}
          {#if d.orientation_model.type === 'binary'}
            <span class="meta">({label('upright')} / {label('reversed')})</span>{#if reversedTerm} <Hint term={reversedTerm} />{/if}
          {/if}
        </dd>
      </div>
      <div>
        <dt>{t('browse.deck.licence')} <Hint term="app:licence" /></dt>
        <dd><code>{d.license_spdx}</code></dd>
      </div>
      <div>
        <dt>{t('browse.deck.source')}</dt>
        <dd>{t('browse.source', { source: d.source })}</dd>
      </div>
      {#if d.locales.length}
        <div>
          <dt>{t('browse.deck.locales')}</dt>
          <dd>{d.locales.join(', ')}</dd>
        </div>
      {/if}
    </dl>

    {#if d.orientation_model.type === 'banded' && d.orientation_model.bands}
      <section class="bands" aria-labelledby="bands-h">
        <h2 id="bands-h" class="section-h">{t('browse.deck.bands')}</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">{t('browse.deck.band')}</th>
              <th scope="col">{t('browse.deck.degrees')}</th>
            </tr>
          </thead>
          <tbody>
            {#each d.orientation_model.bands as b (b.key)}
              <tr>
                <th scope="row">{label(b.key)}</th>
                <td>{t('browse.deck.range', { from: b.from, to: b.to })}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </section>
    {/if}

    {#if d.reading_conventions.notes}<p class="conventions">{d.reading_conventions.notes}</p>{/if}

    <div class="wording">
    <AnnotationPanel
      kind="deck"
      packId={deckId}
      label={d.name}
      locales={d.locales}
      contentLocale={contentLocale()}
      onchange={() => {
        r.retry();
        flags.retry();
      }}
    />
    </div>

    <Background scope={d.system} target={[{ kind: 'deck', id: deckId }, ...aboutTerms]} />

    {#if groups.length === 0}
      <EmptyState title={t('browse.deck.noCards')} />
    {/if}
    {#each groups as g (g.id)}
      {@const term = groupTerm(g.id)}
      <section class="group" aria-labelledby="g-{g.id}">
        {#snippet heading()}
          <h2 id="g-{g.id}" class="section-h">{g.title} <span class="meta">{g.cards.length}</span></h2>
        {/snippet}
        {#if term}
          <Titled {term}>{@render heading()}</Titled>
        {:else}
          {@render heading()}
        {/if}
        <ul class="cards">
          {#each g.cards as c (c.key)}
            <li>
              <a class="card" href={cardHref(c.card_ref, { deck: d.ref })}>
                <CardFace card={c} width={72} />
                <span class="name serif">{c.name}</span>
                {#if flags.data?.isFlagged('card', c.key)}<ReviewBadge />{/if}
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</Page>

<style>
  .back {
    margin-bottom: var(--sp-4);
  }
  .back a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .wording {
    margin-bottom: var(--sp-6);
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: var(--sp-3) var(--sp-5);
    margin: 0 0 var(--sp-6);
  }
  dt {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
  }
  .section-h {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-3);
  }
  .bands,
  .conventions {
    margin-bottom: var(--sp-6);
  }
  table {
    border-collapse: collapse;
  }
  th,
  td {
    padding: var(--sp-2) var(--sp-4) var(--sp-2) 0;
    border-bottom: 1px solid var(--c-line);
    text-align: start;
  }
  thead th {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
  }
  .group {
    margin-bottom: var(--sp-6);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
    gap: var(--sp-4) var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-2);
    border-radius: var(--r-md);
    color: inherit;
    text-decoration: none;
    text-align: center;
  }
  .card:hover {
    background: var(--c-paper-sunken);
  }
  .card:hover .name {
    color: var(--c-accent-strong);
  }
  .name {
    font-size: var(--fs-sm);
    line-height: var(--lh-snug);
    overflow-wrap: anywhere;
  }
</style>
