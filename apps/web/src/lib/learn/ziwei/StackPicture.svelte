<script lang="ts">
  // The palace picture of the stack: the M7 scene of the layer chosen (its 命宫 and role names, its four 四化, its 流耀), drawn by the chart
  // page's own SceneFigure with the 四化 arrows over it. The picture carries no fact the layer table lacks; the twin below it is the
  // accessible alternative, and the skip link leads there. Pin, tooltip and the roving tabindex over the twelve palaces are SceneFigure's.
  import { palaceBranch, ZIWEI_PERIODS } from '@seshatlas/core/chartviz';
  import { chartLang, chartT } from '../../charts/language.js';
  import { neighbour } from '../../charts/payload.js';
  import SceneFigure from '../../charts/SceneFigure.svelte';
  import { ZIWEI_HUA } from '../../charts/scene-words.js';
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import type { FrameHost } from '../frame-loop.js';
  import type { Visibility } from '../visibility.js';
  import ArrowOverlay from './ArrowOverlay.svelte';
  import type { ZiweiLab } from './lab.svelte.js';
  import { PERIOD_OF } from './layers.js';
  import { stackScene } from './scene.js';

  interface Props {
    lab: ZiweiLab;
    tableId: string;
    frameHost?: FrameHost;
    visibility?: Visibility;
  }
  let { lab, tableId, frameHost, visibility }: Props = $props();
  const tc = chartT();
  const lang = chartLang();
  let pinned = $state<string | null>(null);

  const view = $derived(lab.view);
  const heading = $derived.by(() => {
    const l = view?.layer;
    if (!l) return undefined;
    if (l.id === 'liu_fen' || l.id === 'liu_miao') return l.name;
    return lab.childhood && l.id === 'decadal' ? l.name : undefined;
  });
  const scene = $derived.by(() => {
    const v = view;
    const payload = v && lab.payloadOf(v);
    if (!v || !payload) return null;
    const period = v.layer ? PERIOD_OF[v.layer.id] : 'natal';
    return stackScene(payload, period, heading, tc, lang() === 'en');
  });

  const key = (i: number) => `ziwei.palace.${palaceBranch(i)}`;
  const KEY_INDEX = new Map(Array.from({ length: 12 }, (_, i) => [key(i), i]));
  const none = () => t('learn.zw.none');
  /** A palace mark reads like its row of the layer table. */
  const marks = $derived(
    (view?.facts?.palaces ?? []).map((p) => ({
      key: key(p.index),
      label: t('learn.zw.mark', {
        role: p.role,
        ganzhi: p.ganzhi,
        natal: p.natalRole,
        stars: p.stars.join(', ') || none(),
        flowing: p.flowing.join(', ') || none(),
        hua:
          p.hua
            .map((h) => `${h.n} ${tc(`charts.zw.hua.${h.kind}` as MessageKey)}: ${h.star}`)
            .join('; ') || none(),
      }),
    })),
  );
  function navigate(from: string, direction: string): string {
    const index = KEY_INDEX.get(from);
    if (index === undefined) return from;
    if (direction === 'Home') return key(view?.facts?.palaces[0]?.index ?? index);
    const step: Record<string, readonly [number, number]> = {
      Up: [-1, 0],
      Down: [1, 0],
      Left: [0, -1],
      Right: [0, 1],
    };
    const [dr, dc] = step[direction] ?? [0, 0];
    return key(neighbour(index, dr, dc));
  }
  const restart = $derived(
    view?.layer
      ? `${view.layer.id}|${view.layer.index}|${view.layer.stem}|${view.layer.from}|${view.layer.ordinal ?? ''}`
      : '',
  );
  const huaLabel = (kind: 'lu' | 'quan' | 'ke' | 'ji') =>
    ZIWEI_HUA[view ? (lab.head?.options.language ?? 'zh-CN') : 'zh-CN'][kind];
  void ZIWEI_PERIODS;
</script>

{#if scene}
  <SceneFigure
    {scene}
    caption={t('learn.zw.fig.caption')}
    {tableId}
    {marks}
    {navigate}
    storageKey="learn-ziwei"
    bind:pinned
    explain={false}
    note={t('learn.zw.fig.note')}
  >
    {#snippet overlay()}
      {#if view}
        <ArrowOverlay
          shapes={view.shapes}
          width={scene.width}
          height={scene.height}
          label={huaLabel}
          reduced={lab.motion.reduced}
          {restart}
          {...frameHost ? { frameHost } : {}}
          {...visibility ? { visibility } : {}}
        />
      {/if}
    {/snippet}
  </SceneFigure>
{:else}
  <p class="empty" role="status">{lab.blocked ? '' : t('learn.zw.loading')}</p>
{/if}

<style>
  .empty {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
