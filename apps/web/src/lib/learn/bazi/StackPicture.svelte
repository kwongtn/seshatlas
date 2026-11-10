<script lang="ts">
  // The pictures of the stack: the natal four pillars with the 大运 strip (the M7.3 pillars scene, the current cycle marked) and, under it,
  // the flowing pillars of the layer chosen (the same builder, re-keyed). Both are drawn by the chart page's own SceneFigure. Neither carries
  // a fact the tables lack; the twin below is the accessible alternative, and the skip link leads there. Pin, tooltip and the roving
  // tabindex are SceneFigure's.

  import {
    alongRow,
    CYCLES_SHOWN,
    cycleKey,
    type Position,
    pillarKey,
    pillarsNavigate,
    rowText,
  } from '../../charts/bazi-figure.js';
  import { baziWords } from '../../charts/bazi-words.js';
  import { frameBox } from '../../charts/figure.js';
  import SceneFigure from '../../charts/SceneFigure.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { NATAL } from './facts.js';
  import type { BaziLab } from './lab.svelte.js';
  import { COLUMN_LABEL, COLUMNS_OF } from './layers.js';
  import { flowKey, flowScene, natalScene } from './picture.js';
  import type { StackView } from './view.svelte.js';

  let { lab, view, tableId }: { lab: BaziLab; view: StackView; tableId: string } = $props();
  const tw = baziWords().t;
  let pinnedNatal = $state<string | null>(null);
  let pinnedFlow = $state<string | null>(null);

  const natal = $derived.by(() => {
    const head = lab.head;
    const item = lab.shown;
    if (!head || !item) return null;
    try {
      return natalScene(head, item, view.words);
    } catch {
      return null; // a refused text leaves the tables, which are the record, and no picture
    }
  });
  const columns = $derived(COLUMNS_OF[lab.layerId]);
  const flow = $derived.by(() => {
    const head = lab.head;
    const item = lab.shown;
    if (!head || !item || columns.length === 0) return null;
    try {
      return flowScene(head, item, columns, view.words);
    } catch {
      return null;
    }
  });

  const facts = $derived(view.facts);
  const hidden = (p: { hidden: { stem: string; god: string }[] }) =>
    p.hidden.map((h) => `${h.stem}${h.god ? ` ${h.god}` : ''}`).join('、');
  const POS = {
    year: 'charts.bz.year',
    month: 'charts.bz.month',
    day: 'charts.bz.day',
    hour: 'charts.bz.hour',
  } as const;
  /** A mark reads like its row of the table twin. */
  const pillarCard = (name: string, p: NonNullable<typeof facts>['natal'][number]) => {
    const rows: [string, string][] = [
      [tw('charts.bz.tenGod'), p.god],
      [tw('charts.bz.hidden'), hidden(p)],
      [tw('charts.bz.element'), p.elements],
    ];
    if (p.nayin) rows.push([tw('charts.bz.nayin'), p.nayin]);
    if (p.stage) rows.push([tw('charts.bz.stage'), p.stage]);
    return rowText({ title: name, side: p.ganzhi, rows: rows.filter(([, v]) => v) });
  };
  const natalPillars = $derived(
    (facts?.natal ?? []).map((p) => ({ k: p.id as Position, key: pillarKey(p.id as Position), p })),
  );
  const cycleKeys = $derived(
    Array.from({ length: Math.min(facts?.cycles.length ?? 0, CYCLES_SHOWN) }, (_, i) =>
      cycleKey(i),
    ),
  );
  const natalMarks = $derived([
    ...natalPillars.map(({ k, key, p }) => ({ key, label: pillarCard(tw(POS[k]), p) })),
    ...(facts?.cycles ?? []).slice(0, CYCLES_SHOWN).map((c, i) => ({
      key: cycleKey(i),
      label: rowText({
        title: c.ganzhi,
        side: c.current ? `(${tw('charts.bz.current')})` : undefined,
        rows: [
          [tw('charts.bz.tenGod'), c.god],
          [tw('charts.bz.ages'), c.ages],
          [tw('charts.bz.years'), c.years],
        ],
      }),
    })),
  ]);
  const centre = (key: string) => {
    const box = natal ? frameBox(natal, key, 0) : null;
    return box ? box.x + box.w / 2 : 0;
  };
  const natalNavigate = $derived(
    pillarsNavigate(
      natalPillars.map((x) => x.key),
      cycleKeys,
      centre,
    ),
  );
  const flowKeys = $derived(columns.map(flowKey));
  const flowMarks = $derived(
    (facts?.flow ?? []).map((p) => ({
      key: flowKey(p.id as (typeof columns)[number]),
      label: pillarCard(t(COLUMN_LABEL[p.id as (typeof columns)[number]]), p),
    })),
  );
  const flowNavigate = $derived(
    (active: string, d: Parameters<typeof alongRow>[2]) => alongRow(flowKeys, active, d) ?? active,
  );
  // A cycle is measured from the day master; the scene links its stem, and the whole pillar is lit with it.
  const also = (key: string) => (key.startsWith('bazi.dayun.') ? [pillarKey('day')] : []);
</script>

{#if natal}
  <SceneFigure
    scene={natal}
    caption={t('learn.bz.fig.natalCaption')}
    {tableId}
    marks={natalMarks}
    navigate={natalNavigate}
    {also}
    storageKey="learn-bazi-natal"
    bind:pinned={pinnedNatal}
    explain={false}
    note={t('learn.bz.fig.note')}
  />
{:else}
  <p class="empty" role="status">{lab.blocked ? '' : t('learn.bz.loading')}</p>
{/if}
{#if flow}
  <SceneFigure
    scene={flow}
    caption={t('learn.bz.fig.flowCaption')}
    {tableId}
    marks={flowMarks}
    navigate={flowNavigate}
    storageKey="learn-bazi-flow"
    bind:pinned={pinnedFlow}
    explain={false}
  />
{/if}

<style>
  .empty {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
