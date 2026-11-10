<script lang="ts">
  // The text twin of the layer picture (plan 5.2, 7): every fact the picture shows, as tables, and the accessible alternative to it. One
  // row per palace in the order of the layer's own roles, then the four 四化 arrows in the order 禄 权 科 忌. Built from the same
  // data as the picture (`facts.ts`). Names, indexes and 干支 only: no row says what a role, a star or a layer means for a person (P2).
  import { chartT } from '../../charts/language.js';
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import ScrollRegion from '../../methods/ScrollRegion.svelte';
  import type { ZiweiLab } from './lab.svelte.js';
  import { isSliceLayer, LAYER_LABEL } from './layers.js';

  let { lab, id }: { lab: ZiweiLab; id: string } = $props();
  const tc = chartT();
  const view = $derived(lab.view);
  const none = () => t('learn.zw.none');
  const hua = (kind: 'lu' | 'quan' | 'ke' | 'ji') => tc(`charts.zw.hua.${kind}` as MessageKey);
  const place = (p: { ganzhi: string; role: string } | null) =>
    p ? t('learn.zw.table.place', { ganzhi: p.ganzhi, role: p.role }) : '';
</script>

<div class="twin" {id} tabindex="-1">
  {#if view?.layer && view.facts}
    {@const layer = view.layer}
    {@const facts = view.facts}
    <p class="head" data-testid="layer-head">
      {t('learn.zw.table.head', {
        layer: t(LAYER_LABEL[lab.layerId]),
        name: layer.name,
        ganzhi: `${layer.heavenlyStem}${layer.earthlyBranch}`,
        palace: facts.arrows[0] ? place(facts.arrows[0].from) : '',
      })}
    </p>
    {#if isSliceLayer(layer.id)}<p class="note" role="note">{t('learn.gran.extensionNote')}</p>{/if}
    <ScrollRegion label={t('learn.zw.table.palaces')} hint={t('charts.scroll')}>
      <table class="calc" data-testid="palace-table">
        <caption>{t('learn.zw.table.palaces')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('learn.zw.col.role')}</th>
            <th scope="col">{t('learn.zw.col.palace')}</th>
            <th scope="col">{t('learn.zw.col.natal')}</th>
            <th scope="col">{t('learn.zw.col.stars')}</th>
            <th scope="col">{t('learn.zw.col.flowing')}</th>
            <th scope="col">{t('learn.zw.col.hua')}</th>
          </tr>
        </thead>
        <tbody lang={lab.head?.options.language}>
          {#each facts.palaces as p (p.index)}
            <tr data-palace={p.index} data-origin={p.origin ? '1' : undefined}>
              <th scope="row">{p.role}{#if p.origin}<span class="mark"> {t('learn.zw.table.origin')}</span>{/if}</th>
              <td>{p.ganzhi}</td>
              <td>{p.natalRole}</td>
              <td>{p.stars.join('、') || none()}</td>
              <td>{p.flowing.join('、') || none()}</td>
              <td>
                {p.hua.map((h) => `${h.n} ${hua(h.kind)}: ${h.star}`).join('; ') || none()}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
    <ScrollRegion label={t('learn.zw.table.arrows')} hint={t('charts.scroll')}>
      <table class="calc" data-testid="arrow-table">
        <caption>{t('learn.zw.table.arrows')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('learn.zw.col.n')}</th>
            <th scope="col">{t('learn.zw.col.kind')}</th>
            <th scope="col">{t('learn.zw.col.star')}</th>
            <th scope="col">{t('learn.zw.col.from')}</th>
            <th scope="col">{t('learn.zw.col.to')}</th>
          </tr>
        </thead>
        <tbody lang={lab.head?.options.language}>
          {#each facts.arrows as a (a.n)}
            <tr data-arrow={a.n}>
              <th scope="row">{a.n}</th>
              <td>{hua(a.kind)}</td>
              <td>{a.star}</td>
              <td>{place(a.from)}</td>
              <td>
                {a.to === null ? t('learn.zw.table.absent') : a.self ? t('learn.zw.table.self', { place: place(a.to) }) : place(a.to)}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
  {:else if view}
    <p class="head" role="status">
      {t('learn.zw.outside', { layer: t(LAYER_LABEL[lab.layerId]) })}
    </p>
  {:else}
    <p class="head" role="status">{lab.blockedText() ?? t('learn.zw.loading')}</p>
  {/if}
</div>

<style>
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .head,
  .note {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .note {
    border-inline-start: 3px solid var(--c-line-strong);
    padding-inline-start: var(--sp-2);
    color: var(--c-ink-muted);
  }
  .mark {
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  tr[data-origin] th {
    font-weight: var(--fw-bold);
  }
</style>
