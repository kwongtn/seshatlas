<script lang="ts">
  // The card in focus: how it lay (flip or dial), face down, a note. Only the person changes these.
  import { type CardView, type DeckDetail, deriveOrientation } from '@seshatlas/core';
  import { MediaQuery } from 'svelte/reactivity';
  import { packId } from '../browse/links.js';
  import IconButton from '../components/IconButton.svelte';
  import Switch from '../components/Switch.svelte';
  import Background from '../help/Background.svelte';
  import { t } from '../i18n/index.svelte.js';
  import CardFace from './CardFace.svelte';
  import type { PlacementDraft } from './draft.js';
  import OrientationDial from './OrientationDial.svelte';

  interface Props {
    placement: PlacementDraft;
    card: CardView | null;
    deck: DeckDetail;
    /** "3. Hidden influences", or the extra card's role. */
    where: string;
    duplicate?: boolean;
    onchange: (patch: Partial<PlacementDraft>) => void;
    onremove: () => void;
    oncommit?: (() => void) | undefined;
    control?: HTMLElement | undefined;
  }
  let {
    placement,
    card,
    deck,
    where,
    duplicate = false,
    onchange,
    onremove,
    oncommit,
    control = $bindable(),
  }: Props = $props();

  const model = $derived(card?.orientation_model ?? deck.orientation_model);
  const orientation = $derived.by(() => {
    try {
      const key = deriveOrientation(model, placement.rotation_deg).key;
      return deck.orientation_labels[key] ?? key;
    } catch {
      return '';
    }
  });
  let snap = $state(false);
  const roomy = new MediaQuery('min-width: 40rem');
</script>

<section class="current" aria-label={t('wizard.currentCard', { where })}>
  <div class="face">
    <CardFace {card} fallbackName={placement.card_ref} rotation={placement.rotation_deg} {model} faceDown={placement.face_down} width={roomy.current ? 104 : 60} backUrl={deck.back_image_url} />
  </div>
  <div class="body">
    <p class="where meta">{where}</p>
    <p class="name serif">
      {card?.name ?? placement.card_ref}
      {#if model.type !== 'none' && model.type !== 'continuous'}<span class="orient">{orientation}</span>{/if}
    </p>
    {#if duplicate}<p class="dup">{t('wizard.duplicate')}</p>{/if}
    {#if !card}<p class="dup">{t('wizard.missingCard')}</p>{/if}
    <div class="controls">
      {#if model.type !== 'none'}
        <OrientationDial
          {model}
          value={placement.rotation_deg}
          labels={deck.orientation_labels}
          cardName={card?.name ?? placement.card_ref}
          bind:snap
          bind:control
          compact
          onchange={(deg) => onchange({ rotation_deg: deg })}
          {oncommit}
        />
      {/if}
      <Switch label={t('wizard.faceDown')} checked={placement.face_down} onchange={(v) => onchange({ face_down: v })} />
    </div>
    <!-- A symmetric rune has no merkstave: say why there is nothing to flip instead of hiding it silently. -->
    {#if model.type === 'none' && deck.orientation_model.type !== 'none'}
      <p class="meta" data-testid="not-reversible">{t('wizard.notReversible', { card: card?.name ?? placement.card_ref })}</p>
    {/if}
    <label class="note">
      <span class="visually-hidden">{t('wizard.cardNote', { card: card?.name ?? placement.card_ref })}</span>
      <input
        class="control"
        type="text"
        maxlength="2000"
        placeholder={t('wizard.cardNotePlaceholder')}
        value={placement.note}
        oninput={(e) => onchange({ note: e.currentTarget.value })}
      />
    </label>
    <!-- Background (ADR-0086): collapsed, Beginner mode only, a section of its own under the controls, never in the Meaning panel. -->
    {#if card}
      <Background scope={deck.system} level={3} target={{ kind: 'card', deck: packId(deck.ref), key: card.key }} />
    {/if}
  </div>
  <div class="remove">
    <IconButton icon="trash" label={t('wizard.removeCard', { card: card?.name ?? placement.card_ref })} onclick={onremove} />
  </div>
</section>

<style>
  .current {
    position: relative;
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: var(--sp-4);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-1);
  }
  @media (max-width: 40rem) {
    .current {
      grid-template-columns: auto 1fr;
      gap: var(--sp-3);
      padding: var(--sp-3);
    }
    .face {
      padding: 0;
    }
    .name {
      font-size: var(--fs-md);
      padding-inline-end: var(--tap);
    }
    .remove {
      position: absolute;
      top: var(--sp-2);
      right: var(--sp-2);
    }
  }
  .face {
    padding: var(--sp-2);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .name {
    font-size: var(--fs-lg);
    line-height: var(--lh-snug);
  }
  .orient {
    display: block;
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .dup {
    font-size: var(--fs-sm);
    color: var(--c-warning);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
  }
  .note .control {
    font-size: var(--fs-sm);
  }
</style>
