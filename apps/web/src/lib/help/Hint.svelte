<script lang="ts">
  // The (i) of Beginner mode (ADR-0078, plan m8-beginner-mode.md 3.2). A TOGGLETIP, not a tooltip: a button that opens a
  // small popover on click, tap, Enter or Space. Hover and focus do not open it, so WCAG 1.4.13 does not apply and touch
  // works. The native Popover API gives the top layer, Esc and light dismiss, and keeps one open at a time; focus stays on
  // the button. It draws NOTHING while Beginner mode is off, and nothing when the term cannot be resolved.
  // With `children` it is the same toggletip around the screen's OWN words (instructions for one field, not a glossary
  // term): drawn in every mode, resolves nothing, carries no `data-hint` (so the density budget of ADR-0084 does not count it).
  // Never put one inside a <label> or an <option>: it would join the control's name or be unreachable.
  import { type Snippet, tick } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import { beginner } from './beginner.svelte.js';
  import { guides } from './guides.svelte.js';
  import { resolveTerm } from './resolve.js';

  interface Props {
    /** A namespaced id: `app:bundle`. Not used with `children`. */
    term?: string;
    /** The name used in "About {term}" when the visible words beside the (i) differ from the term's title. */
    label?: string;
    /** Where the popover prefers to sit; it flips when there is no room. Below 40rem it is pinned to the bottom edge. */
    placement?: 'auto' | 'above' | 'below';
    /** What the footer says this is not a reading of: the cards of a reading (default) or a chart. */
    subject?: 'cards' | 'chart' | undefined;
    /** The screen's own words for the box, instead of a glossary entry. Needs `name`. */
    children?: Snippet;
    /** With `children`: the button's name and the box's title, already in the interface language. */
    name?: string;
  }
  let {
    term = '',
    label,
    placement = 'auto',
    subject = 'cards',
    children,
    name = '',
  }: Props = $props();
  const own = $derived(children !== undefined);

  const uid = $props.id();
  const id = `hint-${uid}`;

  // Only a mounted Hint of a person who switched the mode on ever fetches the texts, and the guide of its scope (ADR-0081).
  // A failed guide request just leaves the catalog tier (or nothing) to answer; the next Hint to mount asks again.
  $effect(() => {
    if (own || !beginner.on) return;
    beginner.ensure().catch(() => {});
    void guides.stamp; // a choice or an import in Settings: ask again
    guides.ensure(term, i18n.locale).catch(() => {});
  });
  const found = $derived(
    !own && beginner.on && beginner.ready ? resolveTerm(term, i18n.locale) : undefined,
  );

  let button = $state<HTMLButtonElement>();
  let popover = $state<HTMLElement>();
  let open = $state(false);
  let placed = $state(false);
  let more = $state(false);
  /** What a screen reader hears when the popover opens: focus stays on the button, so the text is announced from here. */
  let announced = $state('');
  // The Markdown reader (and the lexer behind it) is fetched when a body is first opened, not with every page that has an (i).
  let Body = $state<typeof import('./HintMarkdown.svelte').default>();

  const EDGE = 8;
  const GAP = 8;
  const MOBILE = '(max-width: 39.999rem)';

  /** Computed, not anchor-positioned: flips above/below and stays inside the viewport. */
  function place() {
    if (!button || !popover) return;
    const b = button.getBoundingClientRect();
    if (window.matchMedia(MOBILE).matches) {
      // Pinned to the bottom edge by the stylesheet: only make sure the sheet does not cover its own button (WCAG 2.4.11).
      const covered = b.bottom + GAP - popover.getBoundingClientRect().top;
      if (covered > 0) window.scrollBy({ top: covered, behavior: 'instant' });
    } else {
      const w = popover.offsetWidth;
      const h = popover.offsetHeight;
      const room = { below: window.innerHeight - b.bottom - GAP, above: b.top - GAP };
      const first = placement === 'above' ? 'above' : 'below';
      const other = first === 'below' ? 'above' : 'below';
      const side = room[first] >= h || room[first] >= room[other] ? first : other;
      const top = side === 'below' ? b.bottom + GAP : b.top - GAP - h;
      const left = b.left + b.width / 2 - w / 2;
      const maxLeft = document.documentElement.clientWidth - w - EDGE;
      popover.style.setProperty('--hint-y', `${Math.max(EDGE, top)}px`);
      popover.style.setProperty(
        '--hint-x',
        `${Math.min(Math.max(EDGE, left), Math.max(EDGE, maxLeft))}px`,
      );
    }
    placed = true;
  }

  function ontoggle(e: Event) {
    open = (e as ToggleEvent).newState === 'open';
    if (open && own) {
      announced = name;
      place();
    } else if (open && found) {
      announced = `${found.term}. ${found.short}`;
      place();
    } else {
      announced = '';
      placed = false;
      more = false;
    }
  }

  // The popover is a fixed box: it follows its button while the page scrolls or resizes.
  $effect(() => {
    if (!open) return;
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, { capture: true });
    };
  });

  async function toggleMore() {
    more = !more;
    if (more && !Body) Body = (await import('./HintMarkdown.svelte')).default;
    await tick();
    place();
  }
</script>

{#if own || found}
  <span class="hint">
    <button
      bind:this={button}
      type="button"
      class="btn"
      data-hint={own ? undefined : term}
      data-toggletip={own || undefined}
      aria-label={found ? t('help.open', { term: label ?? found.term }) : name}
      aria-expanded={open}
      aria-controls={id}
      popovertarget={id}
      popovertargetaction="toggle"
    >
      <Icon name="info" size={18} />
    </button>
    <div
      bind:this={popover}
      {id}
      class="pop"
      popover="auto"
      role="group"
      aria-labelledby="{id}-title"
      data-placed={placed || undefined}
      {ontoggle}
    >
      <div class="head">
        <p class="title" id="{id}-title" lang={found?.lang}>{found?.term ?? name}</p>
        <button type="button" class="close" aria-label={found ? t('help.close') : t('common.close')} popovertarget={id} popovertargetaction="hide">
          <Icon name="close" size={16} />
        </button>
      </div>
      {#if found}
        <p class="short" lang={found.lang}>{found.short}</p>
        {#if found.body}
          <button type="button" class="more" aria-expanded={more} aria-controls="{id}-body" aria-label={more ? t('help.less') : undefined} onclick={toggleMore}>
            {more ? '' : t('help.more')}
          </button>
          {#if more}
            <!-- A region that scrolls must take the keyboard focus (WCAG 2.1.1), so it has a tabindex. -->
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div class="body" id="{id}-body" tabindex="0" role="region" aria-label={t('help.moreOf', { term: label ?? found.term })} lang={found.lang}>
              {#if Body}<Body source={found.body} />{/if}
            </div>
          {/if}
        {/if}
        {#if found.glossary}<a class="glossary" href={found.glossary}>{t('help.glossary')}</a>{/if}
        <p class="foot">{t('help.from', { from: found.from })} {t(subject === 'chart' ? 'help.footer.chart' : 'help.footer')}</p>
      {:else if children}
        {@render children()}
      {/if}
    </div>
    <span class="visually-hidden" role="status">{announced}</span>
  </span>
{/if}

<style>
  .hint {
    /* The hidden status region is absolutely positioned: its containing block must be this span. Otherwise, in a table inside a
       scrolling region (whose box is not positioned), it keeps its place in the table, escapes the region's clip and makes the
       whole page scroll sideways (WCAG 1.4.10; the I Ching hexagram table at 390 px). */
    position: relative;
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
  }
  /* 24px is the minimum target (WCAG 2.5.8); on touch the hit area grows past the glyph without moving the text. */
  .btn {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid transparent; /* shows as a border in forced-colors mode */
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--c-ink-muted);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color var(--dur-1) var(--ease-out),
      color var(--dur-1) var(--ease-out);
  }
  .btn:hover {
    color: var(--c-ink);
    background: var(--c-paper-sunken);
  }
  .btn[aria-expanded='true'] {
    color: var(--c-accent);
    background: var(--c-accent-soft);
  }
  @media (pointer: coarse) {
    .btn::after {
      content: '';
      position: absolute;
      inset: -10px;
    }
  }

  .pop {
    position: fixed;
    inset: auto;
    top: var(--hint-y, 0);
    left: var(--hint-x, 0);
    box-sizing: border-box;
    width: min(44rem, calc(100vw - 2rem));
    /* Taller than the expanded body (.body) plus its text, so the body, not the sheet, is what scrolls. */
    max-height: min(90dvh, 60rem);
    margin: 0;
    padding: var(--sp-3) var(--sp-4);
    overflow: auto;
    overflow-wrap: anywhere;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    box-shadow: var(--shadow-3);
    font-size: var(--fs-sm);
    line-height: var(--lh-body);
    opacity: 0;
  }
  .pop[data-placed] {
    opacity: 1;
    transition: opacity var(--dur-2) var(--ease-out); /* fade only */
  }
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--sp-2);
  }
  .title {
    margin: 0;
    font-family: var(--font-serif);
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-snug);
  }
  .close {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin: -4px -8px 0 0;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--r-sm);
    background: transparent;
    color: var(--c-ink-muted);
    cursor: pointer;
  }
  .close:hover {
    color: var(--c-ink);
    background: var(--c-paper-sunken);
  }
  .short {
    margin: var(--sp-2) 0 0;
  }
  .more {
    min-height: 28px;
    margin-top: var(--sp-2);
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-accent);
    cursor: pointer;
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  /* Open, the text goes and the button is a divider; the name ("Less") is its aria-label. */
  .more[aria-expanded='true'] {
    position: relative;
    display: block;
    width: 100%;
    text-decoration: none;
  }
  .more[aria-expanded='true']::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    top: 50%;
    height: 1px;
    background: var(--c-line-strong);
  }
  .more[aria-expanded='true']:hover::before,
  .more[aria-expanded='true']:focus-visible::before {
    background: var(--c-accent);
  }
  .body {
    max-height: min(80dvh, 28rem);
    margin-top: var(--sp-2);
    padding-inline-end: var(--sp-1);
    overflow: auto;
  }
  .glossary {
    display: inline-block;
    min-height: 28px;
    margin-top: var(--sp-2);
    color: var(--c-accent);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .foot {
    margin: var(--sp-3) 0 0;
    padding-top: var(--sp-2);
    border-top: 1px solid var(--c-line);
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }

  /* Phones: pinned to the bottom edge, not anchored to a tiny target that may sit under the keyboard. */
  @media (max-width: 39.999rem) {
    .pop {
      top: auto;
      inset-inline: 1rem;
      bottom: max(0.5rem, env(safe-area-inset-bottom));
      width: auto;
      padding-bottom: calc(var(--sp-3) + env(safe-area-inset-bottom));
    }
  }
  @media (pointer: coarse) {
    .close {
      width: 44px;
      height: 44px;
      margin: -12px -14px 0 0;
    }
    .more,
    .glossary {
      min-height: 44px;
    }
  }
  @media (forced-colors: active) {
    .btn[aria-expanded='true'] {
      border-color: Highlight;
    }
    .more[aria-expanded='true']::before,
    .more[aria-expanded='true']:hover::before,
    .more[aria-expanded='true']:focus-visible::before {
      background: CanvasText;
    }
    .pop {
      border-color: CanvasText;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pop[data-placed],
    .btn {
      transition: none;
    }
  }
</style>
