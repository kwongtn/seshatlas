<script lang="ts">
  // The I Ching method's hexagram table (Library > Methods): all 64 in King Wen order with a small
  // figure, names and trigrams, and a search. Everything shown is the method pack's data (P2): the
  // app adds no text of its own about what a hexagram means.
  import { effectiveLocaleChain } from '@seshatlas/core';
  import AnnotationPanel from '#lib/annotations/AnnotationPanel.svelte';
  import { contentLocale, loadFlags, NO_FLAGS } from '#lib/annotations/flags.js';
  import ReviewBadge from '#lib/annotations/ReviewBadge.svelte';
  import { resource } from '#lib/api/resource.svelte.js';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import Background from '#lib/help/Background.svelte';
  import Hint from '#lib/help/Hint.svelte';
  import { i18n, t, zhLang } from '#lib/i18n/index.svelte.js';
  import { loadMethodData, resetMethodCache } from '#lib/methods/api.js';
  import HexagramFigure from '#lib/methods/HexagramFigure.svelte';
  import { type FigureLine, hexagramInfo, nameParts } from '#lib/methods/iching.js';
  import ScrollRegion from '#lib/methods/ScrollRegion.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  interface Trigram {
    symbol: string;
    zh: string | null;
    gloss: string | null;
    key: string;
  }
  interface Row {
    n: number;
    lines: FigureLine[];
    zh: string | null;
    pinyin: string | null;
    gloss: string | null;
    lower: Trigram | null;
    upper: Trigram | null;
    judgment: string | null;
    /** Folded text the search looks in: every name, the pinyin. */
    hay: string;
  }

  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  /** Lower case, accents removed: "Qián" is found by "qian". */
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

  const id = $derived(page.params.id ?? '');
  const r = resource(() => loadMethodData(id));
  const d = $derived(r.data);
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  let query = $state('');

  // The person's own wording and review flags (annotations): the names above already carry their wording.
  void settings.load().catch(() => {});
  const flags = resource((signal) => (d ? loadFlags(d.id, signal) : Promise.resolve(NO_FLAGS)));
  const reloadWording = () => {
    resetMethodCache();
    r.retry();
    flags.retry();
  };
  const trigramList = $derived(
    list(d?.data.trigrams)
      .map(obj)
      .filter((x) => typeof x.key === 'string')
      .map((x) => ({
        key: x.key as string,
        symbol: String(x.symbol ?? ''),
        ...nameParts(x.name as never, chain),
      })),
  );

  const rows = $derived.by((): Row[] => {
    const data = d?.data ?? {};
    const trigrams = new Map(
      list(data.trigrams)
        .map(obj)
        .filter((x) => typeof x.key === 'string')
        .map((x): [string, Trigram] => {
          const p = nameParts(x.name as never, chain);
          return [x.key as string, { symbol: String(x.symbol ?? ''), ...p, key: x.key as string }];
        }),
    );
    const trigram = (v: unknown) => (typeof v === 'string' ? (trigrams.get(v) ?? null) : null);
    return list(data.hexagrams)
      .map(obj)
      .filter((h) => typeof h.number === 'number')
      .sort((a, b) => (a.number as number) - (b.number as number))
      .map((h): Row => {
        const n = h.number as number;
        const info = hexagramInfo(data, n);
        const p = nameParts(info.name, chain);
        const names =
          info.name === null
            ? []
            : typeof info.name === 'string'
              ? [info.name]
              : Object.values(info.name);
        const lines = list(h.lines);
        return {
          n,
          lines: lines.length === 6 ? lines.map((l): FigureLine => (l === 1 ? 1 : 0)) : [],
          zh: p.zh,
          pinyin: info.pinyin,
          gloss: p.gloss,
          lower: trigram(obj(h.trigrams).lower),
          upper: trigram(obj(h.trigrams).upper),
          judgment: info.judgment_zh,
          hay: fold([...names, info.pinyin ?? ''].join(' ')),
        };
      });
  });

  // A number matches by its first digits ("1" finds 1 and 10 to 19); words match anywhere in a name
  // or the pinyin, whatever the case and tone marks.
  const shown = $derived.by(() => {
    const q = fold(query).trim().replace(/\s+/g, ' ');
    if (!q) return rows;
    return /^\d+$/.test(q)
      ? rows.filter((x) => String(x.n).startsWith(q))
      : rows.filter((x) => x.hay.includes(q));
  });
</script>

{#snippet tri(x: Trigram | null)}
  {#if x}
    {#if x.symbol}<span class="sym" aria-hidden="true">{x.symbol}</span>{/if}
    {#if x.zh}<span lang={zhLang()}>{x.zh}</span>{/if}
    {#if x.gloss}<span class="gloss">{x.gloss}</span>{/if}
    {#if !x.zh && !x.gloss}{x.key}{/if}
  {/if}
{/snippet}

<Page
  title={d?.name ?? t('library.hex.title')}
  eyebrow={d ? t('library.version', { version: d.version }) : undefined}
  lead={d ? t('library.hex.lead') : undefined}
  help="iching:hexagram"
  width="wide"
>
  <p class="back"><a href={resolve('/library?tab=methods')}>{t('library.back')}</a></p>
  {#if d}
    <div class="wording">
      <AnnotationPanel
        kind="method"
        packId={d.id}
        label={d.name}
        locales={d.locales ?? []}
        contentLocale={contentLocale()}
        onchange={reloadWording}
      />
      {#if flags.data?.isFlagged('method', '-')}<ReviewBadge />{/if}
    </div>
  {/if}
  {#if d}<Background scope={d.adapter} target={{ kind: 'method', id: d.id }} />{/if}
  {#if r.error}
    <ErrorState error={r.error} onretry={r.retry} />
  {:else if !d}
    <Skeleton lines={8} />
  {:else if d.adapter !== 'iching' || rows.length === 0}
    <EmptyState title={t('library.noTable')} icon="library" />
  {:else}
    <div class="search">
      <TextInput
        label={t('library.hex.search')}
        hint={t('library.hex.hint')}
        type="search"
        autocomplete="off"
        bind:value={query}
      />
    </div>
    <p class="count" role="status">{t('library.hex.count', { shown: shown.length, total: rows.length })}</p>
    {#if shown.length === 0}
      <p class="none">{t('library.hex.none')}</p>
    {:else}
      <ScrollRegion label={t('library.hex.caption')}>
        <table>
          <caption class="visually-hidden">{t('library.hex.caption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('library.hex.col.number')}</th>
              <th scope="col">{t('library.hex.col.figure')}</th>
              <th scope="col">{t('library.hex.col.name')}</th>
              <th scope="col">{t('library.hex.col.gloss')}</th>
              <th scope="col">{t('hexagram.upper')} <Hint term="iching:lower-upper-trigram" /></th>
              <th scope="col">{t('hexagram.lower')}</th>
            </tr>
          </thead>
          <tbody>
            {#each shown as x (x.n)}
              <tr>
                <th scope="row">{x.n}</th>
                <td>{#if x.lines.length}<HexagramFigure lines={x.lines} size="sm" decorative />{/if}</td>
                <td class="name">
                  {#if x.zh}<span class="zh serif" lang={zhLang()}>{x.zh}</span>{/if}
                  {#if x.pinyin}<span class="pinyin" lang="zh-Latn-pinyin">{x.pinyin}</span>{/if}
                  {#if x.judgment}
                    <details class="classical">
                      <summary>{t('library.hex.classical')}</summary>
                      <p class="src">{t('library.hex.classicalNote')}</p>
                      <p class="text" lang="zh-Hant">{x.judgment}</p>
                    </details>
                  {/if}
                  {#if flags.data?.isFlagged('hexagram', String(x.n))}<ReviewBadge />{/if}
                  <AnnotationPanel
                    compact
                    kind="hexagram"
                    packId={d.id}
                    refKey={String(x.n)}
                    label={x.zh ?? x.gloss ?? String(x.n)}
                    locales={d.locales ?? []}
                    contentLocale={contentLocale()}
                    onchange={reloadWording}
                  />
                </td>
                <td class="gloss">{x.gloss ?? ''}</td>
                <td>{@render tri(x.upper)}</td>
                <td>{@render tri(x.lower)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {/if}
    {#if trigramList.length}
      <section class="trigrams" aria-labelledby="tri-h">
        <Titled term="iching:trigram"><h2 id="tri-h">{t('annotations.trigrams')}</h2></Titled>
        <ul>
          {#each trigramList as x (x.key)}
            <li>
              <span>
                {#if x.symbol}<span class="sym" aria-hidden="true">{x.symbol}</span>{/if}
                {#if x.zh}<span lang={zhLang()}>{x.zh}</span>{/if}
                {#if x.gloss}<span class="gloss">{x.gloss}</span>{/if}
                {#if !x.zh && !x.gloss}{x.key}{/if}
                {#if flags.data?.isFlagged('trigram', x.key)}<ReviewBadge />{/if}
              </span>
              <AnnotationPanel
                compact
                kind="trigram"
                packId={d.id}
                refKey={x.key}
                label={x.zh ?? x.gloss ?? x.key}
                locales={d.locales ?? []}
                contentLocale={contentLocale()}
                onchange={reloadWording}
              />
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</Page>

<style>
  .wording {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .trigrams {
    margin-top: var(--sp-6);
  }
  .trigrams h2 {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-2);
  }
  .trigrams ul {
    display: grid;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .back {
    margin-bottom: var(--sp-4);
  }
  .back a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .search {
    max-inline-size: 24rem;
  }
  .count {
    margin: var(--sp-2) 0 var(--sp-3);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .none {
    color: var(--c-ink-muted);
  }
  table {
    border-collapse: collapse;
    inline-size: 100%;
    font-size: var(--fs-sm);
  }
  th,
  td {
    padding: var(--sp-2) var(--sp-3) var(--sp-2) 0;
    border-block-end: 1px solid var(--c-line);
    text-align: start;
    vertical-align: top;
  }
  thead th {
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
    white-space: nowrap;
  }
  tbody th {
    font-weight: var(--fw-regular);
    font-variant-numeric: tabular-nums;
  }
  .name {
    min-inline-size: 9rem;
  }
  .zh {
    font-size: var(--fs-md);
    margin-inline-end: var(--sp-2);
  }
  .pinyin,
  .gloss {
    color: var(--c-ink-muted);
  }
  .sym {
    margin-inline-end: var(--sp-1);
  }
  .classical summary {
    display: flex;
    align-items: center;
    min-block-size: var(--tap);
    color: var(--c-accent);
    cursor: pointer;
  }
  .classical p {
    margin: 0 0 var(--sp-1);
    max-inline-size: 22rem;
  }
  .src {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }
  .text {
    font-family: var(--font-serif);
    overflow-wrap: anywhere;
  }
</style>
