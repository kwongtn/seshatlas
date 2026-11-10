<script lang="ts">
  // The Background of a deck, card, spread, method or term (ADR-0086, plan m8-beginner-mode.md 3.5): a guide pack's history and sources,
  // in a collapsed disclosure, in Beginner mode only. It draws NOTHING, and asks for nothing, while the mode is off, and nothing when no
  // guide has an entry for the target. The text is the guide's, shown as written with its certainty, its sources and the guide named
  // (P2: the app writes no interpretation); it is read from the guide store's view of the scope and goes into no bundle, export or MCP
  // response (P7). Nothing here picks, orders by chance or rotates an entry (P1): the order is the guide's.
  // Never put one inside the Meaning panel; it is its own section under it. The heading sits OUTSIDE the <details>, because a heading in a
  // <summary> is flattened by some screen readers; the summary's text is the line that says what is inside.
  import { type MergedEntry, targetKey } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import Disclosure from '../components/Disclosure.svelte';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import { beginner } from './beginner.svelte.js';
  import { guides, textLang } from './guides.svelte.js';

  type Target = MergedEntry['target'];
  interface Props {
    /** The guide scope of the thing: the deck's `system`, `spreads`, the method's `adapter`, the namespace's scope for a term. */
    scope: string;
    /** What the entries are about; a list shows the entries of each target in turn (a spread, then its positions). */
    target: Target | readonly Target[];
    /** The heading level of "Background": 2 on a page, 3 inside a section. The entries are one level lower. */
    level?: 2 | 3;
    /** What the line says this is not a reading of: the cards of a reading (default) or a chart. */
    subject?: 'cards' | 'chart';
    /** The name of a position, for an entry about one (it is printed above the entry's title). */
    positionName?: (key: string) => string | undefined;
  }
  let { scope, target, level = 2, subject = 'cards', positionName }: Props = $props();

  const uid = $props.id();

  // Only a mounted Background of a person who switched the mode on asks for the scope's view, which a (i) of the same scope shares.
  $effect(() => {
    if (!beginner.on) return;
    void guides.stamp; // a choice or an import in Settings: ask again
    guides.loadScope(scope, i18n.locale).catch(() => {});
  });

  const wanted = $derived((Array.isArray(target) ? target : [target]) as Target[]);
  const keys = $derived([...new Set(wanted.map(targetKey))]);
  const entries = $derived.by(() => {
    if (!beginner.on) return [];
    const all = guides.view(scope, i18n.locale)?.background ?? [];
    return keys.flatMap((key) => all.filter((e) => targetKey(e.target) === key));
  });

  // The Markdown reader (and the lexer behind it) is fetched once there is something to read, not with every page that could have one.
  let Body = $state<typeof import('./HintMarkdown.svelte').default>();
  $effect(() => {
    if (entries.length && !Body) import('./HintMarkdown.svelte').then((m) => (Body = m.default));
  });

  const CERTAINTY: Record<MergedEntry['certainty'], IconName> = {
    documented: 'check',
    traditional: 'history',
    disputed: 'alert',
    unknown: 'search',
  };
  const isWeb = (url: string | undefined): url is string => !!url?.startsWith('https://');
  const place = (e: MergedEntry) =>
    e.target.kind === 'position' ? positionName?.(e.target.key) : undefined;
</script>

{#if entries.length}
  {#key keys.join('\n')}
    <section class="background" data-background aria-labelledby="{uid}-h">
      <svelte:element this={`h${level}`} id="{uid}-h" class="h" data-level={level}>{t('background.title')}</svelte:element>
      <details>
        <summary>
          <Icon name="chevron-right" size={16} />
          <span>{t(subject === 'chart' ? 'background.lead.chart' : 'background.lead.cards')}</span>
        </summary>
        <ul class="entries">
          {#each entries as e (`${e.from.guide}/${e.id}`)}
            {@const lang = textLang(e.from, i18n.locale)}
            {@const where = place(e)}
            <li class="entry" data-background-entry={e.id}>
              {#if where}<p class="where">{t('background.position', { name: where })}</p>{/if}
              <svelte:element this={`h${level + 1}`} class="title" {lang}>{e.title}</svelte:element>
              <p class="tags">
                <span class="kind">{t(`background.kind.${e.kind}`)}</span>
                <Badge icon={CERTAINTY[e.certainty]} tone={e.certainty === 'disputed' ? 'warning' : 'neutral'}>{t(`background.certainty.${e.certainty}`)}</Badge>
                {#if e.review?.status === 'draft'}
                  <Badge tone="warning" icon="eye">{t('glossary.review.draft')}</Badge>
                {:else if e.review?.status === 'reviewed'}
                  <Badge tone="success" icon="check">{t('glossary.review.reviewed', { name: e.review.checked_by ?? '' })}</Badge>
                {/if}
              </p>
              <div class="body" {lang}>{#if Body}<Body source={e.body} />{/if}</div>
              <div class="cites">
                <Disclosure id="{uid}-{e.id}-s" label={t('glossary.sources')}>
                  <ul class="sources" aria-labelledby="{uid}-{e.id}-s">
                    {#each e.sources as src, n (n)}
                      <li>
                        <span {lang}>{src.cite}</span>
                        {#if isWeb(src.url)}
                          <a href={src.url} rel="noopener noreferrer" target="_blank">{src.url}</a>
                          {#if src.accessed}<span class="accessed">({t('background.accessed', { date: src.accessed })})</span>{/if}
                        {/if}
                        {#if src.quote}
                          <blockquote {lang}>
                            {src.quote}
                            <footer>{t('background.quote', { license: src.quote_license ?? '' })}</footer>
                          </blockquote>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                </Disclosure>
              </div>
              <p class="foot">{t('glossary.from', { name: e.from.name })}</p>
            </li>
          {/each}
        </ul>
      </details>
    </section>
  {/key}
{/if}

<style>
  .background {
    min-width: 0;
    margin-block: var(--sp-5);
    font-size: var(--fs-sm);
  }
  .h {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-lg);
  }
  .h[data-level='3'] {
    font-family: var(--font-sans);
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  summary {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-block-size: var(--tap);
    color: var(--c-accent);
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary > :global(.icon) {
    transition: transform var(--dur-1) var(--ease-out);
  }
  details[open] > summary > :global(.icon) {
    transform: rotate(90deg);
  }
  .entries {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    margin: 0;
    padding: var(--sp-2) 0 0;
    list-style: none;
  }
  .entry {
    max-width: var(--measure);
    padding-top: var(--sp-4);
    border-top: 1px solid var(--c-line);
    overflow-wrap: anywhere;
  }
  .where,
  .foot {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }
  .cites {
    margin-top: var(--sp-3);
  }
  .foot {
    margin-top: var(--sp-2);
  }
  .title {
    margin: 0;
    font-family: var(--font-serif);
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-snug);
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
    margin: var(--sp-1) 0 var(--sp-2);
  }
  .kind {
    color: var(--c-ink-muted);
  }
  .sources {
    margin: 0;
    padding-inline-start: var(--sp-5);
    list-style: disc;
    color: var(--c-ink-muted);
  }
  .sources li + li {
    margin-top: var(--sp-1);
  }
  .sources blockquote {
    margin: var(--sp-1) 0 0;
    padding-inline-start: var(--sp-3);
    border-inline-start: 3px solid var(--c-line-strong);
  }
  .sources footer {
    font-size: var(--fs-xs);
  }
  @media (forced-colors: active) {
    .entry {
      border-top-color: CanvasText;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    summary > :global(.icon) {
      transition: none;
    }
  }
</style>
