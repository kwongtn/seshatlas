<script lang="ts">
  // The person names the card they drew (SPEC §8.2): type-ahead over every locale's names, codes
  // and canonical keys, or tap it in the grid by arcana and suit, or in their recent cards. Enter
  // places the highlighted match (Shift+Enter places it reversed on flip decks). With nothing typed,
  // nothing is highlighted: the chooser never offers a card on its own.
  import type { CardView, DeckDetail } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import Tabs from '../components/Tabs.svelte';
  import { t } from '../i18n/index.svelte.js';
  import CardFace from './CardFace.svelte';
  import { groupCards, indexDeck, searchDeck } from './card-search.js';
  import { cardHint } from './card-text.js';

  interface Props {
    deck: DeckDetail;
    /** "Card for Past (1 of 7)". */
    label: string;
    /** card_refs the person used recently with this deck, newest first. */
    recent?: readonly string[];
    /** card_refs already in this reading (shown, never hidden: a card may be laid twice). */
    used?: readonly string[];
    onchoose: (card: CardView, options: { reversed: boolean }) => void;
    input?: HTMLInputElement | undefined;
    disabled?: boolean;
  }

  const uid = $props.id();
  let {
    deck,
    label,
    recent = [],
    used = [],
    onchoose,
    input = $bindable(),
    disabled = false,
  }: Props = $props();

  let query = $state('');
  let active = $state(-1);
  let group = $state('major');

  const index = $derived(indexDeck(deck.cards));
  const results = $derived(searchDeck(index, query, 12));
  const groups = $derived(
    groupCards(deck.cards, deck.suit_names, {
      major: t('chooser.major'),
      // The cards that belong to no suit: jokers in a playing-card deck, the whole of a numbered deck.
      other:
        deck.system === 'playing-cards'
          ? t('chooser.jokers')
          : deck.system === 'lenormand'
            ? t('chooser.allCards')
            : t('chooser.other'),
      aett: (key) => t('chooser.aett', { aett: key }),
    }),
  );
  const placeholder = $derived(
    deck.system === 'lenormand'
      ? t('chooser.placeholder.lenormand')
      : deck.system === 'playing-cards'
        ? t('chooser.placeholder.playing')
        : deck.system === 'runes'
          ? t('chooser.placeholder.runes')
          : t('chooser.placeholder'),
  );
  const byRef = $derived(new Map(deck.cards.map((c) => [c.card_ref, c])));
  const recentCards = $derived(
    recent
      .map((r) => byRef.get(r))
      .filter((c): c is CardView => !!c)
      .slice(0, 8),
  );
  const usedSet = $derived(new Set(used));
  const flips = $derived(deck.orientation_model.type === 'binary');
  const listId = `chooser-${uid}-list`;

  $effect(() => {
    active = query.trim() && results.length ? 0 : -1;
  });
  $effect(() => {
    if (!groups.some((g) => g.id === group) && groups[0]) group = groups[0].id;
  });

  function take(card: CardView, reversed = false) {
    // A card that cannot be reversed (a symmetric rune) is never placed reversed.
    onchoose(card, { reversed: reversed && flips && card.orientation_model.type === 'binary' });
    query = '';
    active = -1;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      active = (active + 1) % results.length;
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      active = active <= 0 ? results.length - 1 : active - 1;
    } else if (e.key === 'Enter') {
      const card = active >= 0 ? results[active] : undefined;
      if (card) {
        e.preventDefault();
        take(card, e.shiftKey);
      }
    } else if (e.key === 'Escape' && query) {
      e.preventDefault();
      e.stopPropagation();
      query = '';
    }
  }

  const otherName = (card: CardView) =>
    Object.entries(card.name_i18n).find(([, v]) => v !== card.name)?.[1] ?? '';
  // Under the name: the card's number, inset or letter for decks without images, else the other language.
  const detail = (card: CardView) => {
    const hint = cardHint(card);
    return hint
      ? [hint, otherName(card)].filter(Boolean).join(' · ')
      : otherName(card) || card.canonical || '';
  };
</script>

<div class="chooser">
  <div class="search">
    <label class="label" for="chooser-{uid}">{label}</label>
    <input
      bind:this={input}
      id="chooser-{uid}"
      class="control"
      type="text"
      role="combobox"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="done"
      aria-autocomplete="list"
      aria-expanded={!!query.trim() && results.length > 0}
      aria-controls={listId}
      aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
      aria-describedby="chooser-{uid}-hint"
      {placeholder}
      bind:value={query}
      {onkeydown}
      {disabled}
    />
    <p class="hint" id="chooser-{uid}-hint">{flips ? t('chooser.hintFlip') : t('chooser.hint')}</p>
  </div>

  <!-- No match is a plain list holding the message: a listbox without options is an ARIA violation. -->
  <ul class="results" id={listId} role={results.length ? 'listbox' : undefined} aria-label={results.length ? t('chooser.results') : undefined} hidden={!query.trim()}>
    {#each results as card, i (card.card_ref)}
      <!-- Keyboard selection happens on the input (aria-activedescendant); the click is for pointers. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li
        id="{listId}-{i}"
        role="option"
        aria-selected={i === active}
        class:active={i === active}
        onpointerdown={(e) => e.preventDefault()}
        onclick={() => take(card)}
      >
        <CardFace {card} width={30} />
        <span class="names">
          <span class="name serif">{card.name}</span>
          <span class="other">{detail(card)}</span>
        </span>
        {#if usedSet.has(card.card_ref)}<Badge tone="warning">{t('chooser.already')}</Badge>{/if}
      </li>
    {:else}
      <li class="none">{t('combobox.noResults', { query })}</li>
    {/each}
  </ul>
  <p class="visually-hidden" aria-live="polite">
    {#if query.trim()}{results.length ? t('combobox.results', { count: results.length }) : t('combobox.noResults', { query })}{/if}
  </p>

  {#if !query.trim()}
    {#if recentCards.length}
      <section class="recent" aria-labelledby="chooser-{uid}-recent">
        <h3 class="sub" id="chooser-{uid}-recent">{t('chooser.recent')}</h3>
        <ul class="row">
          {#each recentCards as card (card.card_ref)}
            <li>
              <button type="button" class="tile" onclick={() => take(card)} {disabled}>
                <CardFace {card} width={44} />
                <span class="cap">{card.name}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    <Tabs label={t('chooser.groups')} tabs={groups.map((g) => ({ id: g.id, label: g.label }))} bind:selected={group}>
      {#snippet panel(id)}
        {@const g = groups.find((x) => x.id === id)}
        <ul class="grid">
          {#each g?.cards ?? [] as card (card.card_ref)}
            <li>
              <button
                type="button"
                class="tile"
                class:used={usedSet.has(card.card_ref)}
                onclick={() => take(card)}
                {disabled}
              >
                <!-- No aria-label: the visible caption names the button (WCAG 2.5.3); the face is decoration. -->
                <CardFace {card} width={52} />
                <span class="cap">{card.name}</span>{#if usedSet.has(card.card_ref)}{' '}<span class="visually-hidden">({t('chooser.already')})</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {/snippet}
    </Tabs>
  {/if}
</div>

<style>
  .chooser {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .label {
    display: block;
    margin-bottom: var(--sp-2);
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .control {
    font-size: var(--fs-md);
    min-height: 52px;
  }
  .hint {
    margin-top: var(--sp-1);
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  .results {
    margin: 0;
    padding: var(--sp-1);
    list-style: none;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-2);
    max-height: 22rem;
    overflow-y: auto;
  }
  .results li {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 52px;
    padding: var(--sp-1) var(--sp-2);
    border-radius: var(--r-sm);
    cursor: pointer;
  }
  .results li:hover {
    background: var(--c-paper-sunken);
  }
  .results li.active {
    background: var(--c-accent-soft);
    outline: 1px solid var(--c-accent);
  }
  .results li.none {
    cursor: default;
    color: var(--c-ink-muted);
  }
  .names {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .other {
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  .sub {
    margin-bottom: var(--sp-2);
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  .row,
  .grid {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    gap: var(--sp-2);
    overflow-x: auto;
    padding-bottom: var(--sp-1);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(4.75rem, 1fr));
    gap: var(--sp-2);
  }
  .tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-1);
    width: 100%;
    min-height: var(--tap);
    padding: var(--sp-2) var(--sp-1);
    border: 1px solid transparent;
    border-radius: var(--r-md);
    background: none;
    color: var(--c-ink);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .tile:hover {
    background: var(--c-paper-sunken);
  }
  .tile:active {
    transform: scale(0.97);
  }
  .tile.used {
    border-style: dashed;
    border-color: var(--c-warning);
  }
  .cap {
    font-size: var(--fs-xs);
    line-height: 1.25;
    text-align: center;
    max-width: 6rem;
    overflow-wrap: anywhere;
  }
  .row .tile {
    width: 5rem;
  }
</style>
