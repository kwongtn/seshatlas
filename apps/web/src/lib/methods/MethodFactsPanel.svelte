<script lang="ts">
  // "Method facts" on the reading page for the card methods (Lenormand, playing cards, runes,
  // oracle): the server's `facts` as plain tables. They are counts and positions over what the
  // person recorded, never an interpretation (P2). The caller adds no heading. I Ching has its own
  // panel (CastPanel), tarot facts are not shown here, and an unknown adapter shows nothing.
  // The object comes from the server, so every field is read leniently.
  import { type DeckDetail, effectiveLocaleChain, resolveI18nDisplay } from '@seshatlas/core';
  import Hint from '../help/Hint.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import { isPlayingSuit, suitWord } from '../reading/card-text.js';
  import ScrollRegion from './ScrollRegion.svelte';

  interface Props {
    facts: ({ adapter: string } & Record<string, unknown>) | null | undefined;
    /** The deck of the reading, when loaded: the facts carry keys, the deck has their names. */
    deck?: Pick<DeckDetail, 'cards' | 'suit_names' | 'orientation_labels'> | null | undefined;
  }

  type Cell = string | number;
  /** A column head; with `help` it carries the (i) of a glossary term beside it (Beginner mode, ADR-0084). */
  type Head = string | { label: string; help: string };
  interface Tbl {
    id: string;
    caption: string;
    head: Head[];
    rows: Cell[][];
    note?: string;
  }
  /** Above this many rows a table is folded into a closed <details>. */
  const FOLD = 12;

  const uid = $props.id();
  let { facts, deck }: Props = $props();

  // Keys to names: the deck's own words first, then a small catalog for the closed vocabularies; an unknown key stays as it is.
  const suitName = (k: string): string =>
    deck?.suit_names?.[k] ?? (isPlayingSuit(k) ? suitWord(k) : k);
  const aettName = (k: string): string =>
    k === 'none'
      ? t('facts.aettNone')
      : ['freyr', 'hagal', 'tyr'].includes(k)
        ? t('chooser.aett', { aett: k })
        : k;
  const orientationName = (k: string): string =>
    deck?.orientation_labels?.[k] ?? t('facts.orientation', { key: k });
  const cardName = (ref: string): string =>
    deck?.cards.find((c) => c.card_ref === ref)?.name ?? ref;

  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');
  const num = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;
  const cell = (v: unknown): Cell => (typeof v === 'number' || typeof v === 'string' ? v : '');

  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  /** A card name as the facts carry it, in the locale chain; the card ref when it has none. */
  const nameOf = (name: unknown, ref: unknown, locale?: unknown): string => {
    const n =
      typeof name === 'string' || (name && typeof name === 'object')
        ? resolveI18nDisplay(
            name as Parameters<typeof resolveI18nDisplay>[0],
            chain,
            str(locale) || undefined,
          )
        : undefined;
    return n || str(ref);
  };

  /** `[{key, count}]` as rows of [label, count]; rows without a label or count are dropped. */
  const counts = (v: unknown, field: string, label: (k: string) => string = (k) => k): Cell[][] =>
    list(v)
      .map(obj)
      .filter((r) => str(r[field]) && num(r.count) !== null)
      .map((r) => [label(str(r[field])), num(r.count) as number]);

  /** A fact table of [name, value] rows, omitting values the facts do not carry. */
  const figures = (rows: [string, unknown][]): Cell[][] =>
    rows.flatMap(([k, v]) => (num(v) === null ? [] : [[k, num(v) as number]]));

  const lenormand = (f: Record<string, unknown>) => {
    const out: Tbl[] = [];
    const notes: string[] = [];
    const cards = list(f.cards).map(obj);
    const at = new Map(cards.map((c) => [str(c.position), c]));
    const place = (pos: string): string => {
      const c = at.get(pos);
      return c ? `${pos} · ${nameOf(c.name, c.card_ref, c.default_locale)}` : pos;
    };
    const pairs = (v: unknown): Cell[][] =>
      list(v).flatMap((p) =>
        Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string'
          ? [[place(p[0]), place(p[1])]]
          : [],
      );

    const grid = obj(f.grid);
    const gridRows = num(grid.rows);
    const gridCols = num(grid.cols);
    const layout = figures([[t('facts.n.cards'), cards.length || null]]);
    if (gridRows !== null && gridCols !== null)
      layout.push([t('facts.n.grid'), t('facts.gridSize', { rows: gridRows, cols: gridCols })]);
    else if (cards.length) notes.push(t('facts.noGrid'));
    if (layout.length)
      out.push({
        id: 'layout',
        caption: t('facts.cap.layout'),
        head: [t('facts.col.fact'), t('facts.col.value')],
        rows: layout,
      });

    const sig = obj(f.significator);
    if (str(sig.card_ref)) {
      out.push({
        id: 'significator',
        caption: t('facts.cap.significator'),
        head: [t('facts.col.card'), t('facts.col.position')],
        rows: [
          [
            nameOf(sig.name, sig.card_ref, sig.default_locale),
            str(sig.position) || t('facts.notLaid'),
          ],
        ],
      });
    } else notes.push(t('facts.sigNone'));

    const pairHead = [t('facts.col.first'), t('facts.col.second')];
    const mirror = obj(f.mirror);
    const centre = obj(mirror.centre);
    const mirrorNote =
      num(centre.row) !== null && num(centre.col) !== null
        ? t('facts.mirrorCentre', {
            source: str(centre.source),
            row: String(centre.row),
            col: String(centre.col),
          })
        : undefined;
    const pairTables: [string, string, unknown, string | undefined][] = [
      ['adjacent', t('facts.cap.adjacent'), f.adjacent, undefined],
      ['diagonal', t('facts.cap.diagonal'), f.diagonal, undefined],
      ['knight', t('facts.cap.knight'), f.knight, undefined],
      ['mirror', t('facts.cap.mirror'), mirror.pairs, mirrorNote],
    ];
    for (const [id, caption, v, note] of pairTables) {
      const rows = pairs(v);
      if (rows.length) out.push({ id, caption, head: pairHead, rows, ...(note ? { note } : {}) });
    }

    const own = new Set(list(f.own_house).map(str));
    const houses = list(f.houses)
      .map(obj)
      .filter((h) => num(h.house) !== null)
      .map((h) => [
        num(h.house) as number,
        place(str(h.position)),
        num(h.number) ?? '',
        own.has(str(h.position)) ? t('facts.yes') : t('facts.no'),
      ]);
    if (houses.length)
      out.push({
        id: 'houses',
        caption: t('facts.cap.houses'),
        head: [
          { label: t('facts.col.house'), help: 'lenormand:house' },
          t('facts.col.card'),
          t('facts.col.number'),
          { label: t('facts.col.ownHouse'), help: 'lenormand:own-house' },
        ],
        rows: houses,
      });

    const distances = list(f.distances)
      .map(obj)
      .filter((d) => str(d.position) && num(d.chebyshev) !== null && num(d.manhattan) !== null)
      .map((d) => [place(str(d.position)), cell(d.chebyshev), cell(d.manhattan)]);
    if (distances.length)
      out.push({
        id: 'distances',
        caption: t('facts.cap.distances'),
        head: [t('facts.col.card'), t('facts.col.chebyshev'), t('facts.col.manhattan')],
        rows: distances,
      });
    return { out, notes };
  };

  /** The tables every card method shares: one of counts, then the lists. */
  const orientations = (f: Record<string, unknown>): Tbl => ({
    id: 'orientations',
    caption: t('facts.cap.orientations'),
    head: [t('facts.col.orientation'), t('facts.col.count')],
    rows: counts(f.orientations, 'key', orientationName),
  });
  const keyed = (id: string, caption: string, head: Head, rows: Cell[][]): Tbl => ({
    id,
    caption,
    head: [head, t('facts.col.count')],
    rows,
  });
  const summary = (rows: Cell[][]): Tbl => ({
    id: 'counts',
    caption: t('facts.cap.counts'),
    head: [t('facts.col.fact'), t('facts.col.value')],
    rows,
  });

  const built = $derived.by((): { out: Tbl[]; notes: string[] } => {
    const f = obj(facts);
    switch (str(f.adapter)) {
      case 'lenormand':
        return lenormand(f);
      case 'playing-cards':
        return {
          notes: [],
          out: [
            summary(
              figures([
                [t('facts.n.cards'), f.positions],
                [t('facts.n.jokers'), f.jokers],
                [t('facts.n.courts'), f.courts],
                [t('facts.n.unknown'), f.unknown],
              ]),
            ),
            keyed(
              'suits',
              t('facts.cap.suits'),
              { label: t('facts.col.suit'), help: 'playing-cards:suit' },
              counts(f.suits, 'suit', suitName),
            ),
            keyed(
              'colours',
              t('facts.cap.colours'),
              t('facts.col.colour'),
              counts(f.colours, 'colour', (c) => t('facts.colour', { colour: c })),
            ),
            {
              id: 'repeated',
              caption: t('facts.cap.repeated'),
              head: [
                { label: t('facts.col.rank'), help: 'playing-cards:rank' },
                t('facts.col.kind'),
                t('facts.col.count'),
                t('facts.col.suits'),
              ],
              rows: list(f.repeated_ranks)
                .map(obj)
                .filter((r) => str(r.rank) && num(r.count) !== null)
                .map((r) => [
                  str(r.rank),
                  t('facts.repeat', { kind: str(r.kind) }),
                  num(r.count) as number,
                  list(r.suits).map(str).filter(Boolean).map(suitName).join(', '),
                ]),
            },
            orientations(f),
          ].filter((x) => x.rows.length),
        };
      case 'runes':
        return {
          notes: [],
          out: [
            summary(
              figures([
                [t('facts.n.runes'), f.positions],
                [t('facts.n.faceDown'), f.face_down],
                [t('facts.n.unknown'), f.unknown],
              ]),
            ),
            keyed(
              'aetts',
              t('facts.cap.aetts'),
              { label: t('facts.col.aett'), help: 'runes:aett' },
              counts(f.aetts, 'aett', aettName),
            ),
            {
              id: 'nonReversible',
              caption: t('facts.cap.nonReversible'),
              head: [t('facts.col.card')],
              rows: list(f.non_reversible)
                .map(str)
                .filter(Boolean)
                .map((r) => [cardName(r)]),
            },
            orientations(f),
          ].filter((x) => x.rows.length),
        };
      case 'oracle':
        return {
          notes: [],
          out: [
            summary(
              figures([
                [t('facts.n.cards'), f.positions],
                [t('facts.n.unknown'), f.unknown],
              ]),
            ),
            keyed('themes', t('facts.cap.themes'), t('facts.col.theme'), counts(f.themes, 'theme')),
            keyed(
              'elements',
              t('facts.cap.elements'),
              t('facts.col.element'),
              counts(f.elements, 'element'),
            ),
            orientations(f),
          ].filter((x) => x.rows.length),
        };
      default:
        return { out: [], notes: [] };
    }
  });
</script>

{#snippet grid(tb: Tbl, folded: boolean)}
  {#if tb.note}<p class="note">{tb.note}</p>{/if}
  <ScrollRegion label={tb.caption}>
    <table>
      <caption class:visually-hidden={folded}>{tb.caption}</caption>
      <thead>
        <tr>
          {#each tb.head as h, i (i)}<th scope="col">{typeof h === 'string' ? h : h.label}{#if typeof h !== 'string'} <Hint term={h.help} />{/if}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each tb.rows as row, r (r)}
          <tr>
            {#each row as c, i (i)}
              {#if i === 0}<th scope="row">{c}</th>{:else}<td>{c}</td>{/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </ScrollRegion>
{/snippet}

{#if built.out.length}
  <section class="facts" aria-labelledby="mf-{uid}">
    <h2 id="mf-{uid}">{t('facts.title')}</h2>
    <p class="lead">{t('facts.lead')}</p>
    {#each built.notes as n (n)}<p class="quiet">{n}</p>{/each}
    {#each built.out as tb (tb.id)}
      {#if tb.rows.length > FOLD}
        <details>
          <summary>{t('facts.summary', { caption: tb.caption, count: tb.rows.length })}</summary>
          {@render grid(tb, true)}
        </details>
      {:else}
        {@render grid(tb, false)}
      {/if}
    {/each}
  </section>
{/if}

<style>
  .facts {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h2 {
    margin: 0;
  }
  .lead,
  .note,
  .quiet {
    margin: 0;
    color: var(--c-ink-muted);
    max-width: var(--measure);
  }
  .note {
    font-size: var(--fs-sm);
  }
  details {
    min-width: 0;
  }
  summary {
    display: flex;
    align-items: center;
    min-block-size: var(--tap);
    color: var(--c-accent);
    font-size: var(--fs-sm);
    cursor: pointer;
  }
  table {
    border-collapse: collapse;
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  caption {
    padding-block-end: var(--sp-1);
    text-align: start;
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  th,
  td {
    padding: var(--sp-1) var(--sp-4) var(--sp-1) 0;
    border-block-end: 1px solid var(--c-line);
    text-align: start;
    vertical-align: top;
    white-space: nowrap;
  }
  thead th {
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
  }
  tbody th {
    font-weight: var(--fw-regular);
  }
</style>
