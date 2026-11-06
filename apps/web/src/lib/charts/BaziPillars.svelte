<script lang="ts">
  // The 八字 pillars picture (ADR-0070): the core scene (`buildBaziPillarsScene`: four pillars with their ten gods, stems,
  // branches and hidden stems, the 大运 strip with the current cycle marked, the element bars) drawn and made interactive
  // by SceneFigure. Pin a pillar and its stem, branch, hidden stems and ten god stay lit; pin a cycle and the day pillar it
  // is measured from stays lit. The tables stay the record: a mark's label is its row. The pillars read left to right
  // 年月日时 or right to left 时日月年, a choice kept on this device.
  import type { BaziPayload } from '@seshatlas/core';
  import { buildBaziPillarsScene } from '@seshatlas/core/chartviz';
  import { untrack } from 'svelte';
  import Segmented from '../components/Segmented.svelte';
  import {
    CYCLES_SHOWN,
    cycleKey,
    POSITIONS,
    type Position,
    pillarKey,
    pillarsNavigate,
  } from './bazi-figure.js';
  import { baziWords } from './bazi-words.js';
  import { frameBox, readStored, writeStored } from './figure.js';
  import { pictureState } from './picture-state.svelte.js';
  import SceneFigure from './SceneFigure.svelte';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    pillarLabels,
    cycleLabels,
    tableId,
  }: {
    payload: BaziPayload;
    /** The text of each pillar's row in the table twin, and of each cycle's. */
    pillarLabels: Readonly<Record<Position, string>>;
    cycleLabels: readonly string[];
    /** The id of the block holding the tables: the skip link leads there. */
    tableId: string;
  } = $props();
  const uid = $props.id();
  const { t, gloss, strings } = baziWords();

  const ORDER_KEY = 'seshatlas.charts.bazi.order';
  type Order = 'ltr' | 'rtl';
  let order = $state<Order>(readStored(ORDER_KEY) === 'rtl' ? 'rtl' : 'ltr');
  // The chart style (ADR-0075): its look, and its column order as the start when the person has not chosen one here.
  const style = $derived(chartStyle('bazi', gloss()));
  const styled = untrack(() => readStored(ORDER_KEY) === null);
  $effect(() => {
    const o = style?.layout['bazi.order'];
    if (styled && (o === 'rtl' || o === 'ltr')) order = o;
  });
  // What this picture shows now, for "Save as a picture" (ADR-0073).
  const picture = pictureState();
  $effect(() => {
    if (picture) picture.bazi = { order };
  });
  $effect(() => () => {
    if (picture) picture.bazi = null;
  });
  let pinned = $state<string | null>(null);

  const scene = $derived.by(() => {
    try {
      return buildBaziPillarsScene(payload, {
        strings: strings(),
        language: gloss(),
        order,
        ...(style ? { style } : {}),
      });
    } catch {
      return null; // a refused text leaves the tables, which are the record, and no picture
    }
  });

  const shown = $derived<readonly Position[]>(
    order === 'rtl' ? [...POSITIONS].reverse() : POSITIONS,
  );
  const cycleKeys = $derived(
    Array.from({ length: Math.min(payload.da_yun.cycles.length, CYCLES_SHOWN) }, (_, i) =>
      cycleKey(i),
    ),
  );
  const marks = $derived([
    ...shown.map((k) => ({ key: pillarKey(k), label: pillarLabels[k] })),
    ...cycleKeys.map((key, i) => ({ key, label: cycleLabels[i] ?? '' })),
  ]);
  const centre = (key: string) => {
    const box = scene ? frameBox(scene, key, 0) : null;
    return box ? box.x + box.w / 2 : 0;
  };
  const navigate = $derived(
    pillarsNavigate(
      shown.map((k) => pillarKey(k)),
      cycleKeys,
      centre,
    ),
  );
  // A cycle is measured from the day master; the scene links its stem, and the whole pillar is lit with it (a lit child
  // inside a dimmed pillar would be dimmed too).
  const also = (key: string) => (key.startsWith('bazi.dayun.') ? [pillarKey('day')] : []);
</script>

<section aria-labelledby="{uid}-h">
  <h4 id="{uid}-h">{t('charts.bzp.title')}</h4>
  {#if scene}
    <SceneFigure
      {scene}
      palette={style?.palette ?? null}
      caption={t('charts.bzp.caption')}
      {tableId}
      {marks}
      {navigate}
      {also}
      storageKey="bazi-pillars"
      bind:pinned
    >
      {#snippet toolbar()}
        <Segmented
          size="sm"
          label={t('charts.bz.order')}
          options={[
            { value: 'ltr', label: t('charts.bz.order.ltr') },
            { value: 'rtl', label: t('charts.bz.order.rtl') },
          ]}
          bind:value={order}
          onchange={(v) => writeStored(ORDER_KEY, v)}
        />
      {/snippet}
    </SceneFigure>
  {/if}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  h4 {
    font-size: var(--fs-md);
    margin: 0;
  }
</style>
