<script lang="ts">
  // How many of the natal bodies fall in each element and each modality (ADR-0066 `westernCounts`, ADR-0069): the counts
  // only, as numbers with a bar of one pip per body. The number is the text twin of the bar and nothing is read into it:
  // no "strong", no "weak", no ranking.
  import type { WesternPayload } from '@seshatlas/core';
  import {
    WESTERN_ELEMENTS,
    WESTERN_MODALITIES,
    westernCounts,
    westernElementKey,
    westernModalityKey,
  } from '@seshatlas/core/chartviz';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { chartT } from './language.js';

  let { payload }: { payload: WesternPayload } = $props();
  const t = chartT();
  const counts = $derived(westernCounts(payload));
  const groups = $derived(
    counts
      ? ([
          {
            id: 'elements',
            rows: WESTERN_ELEMENTS.map((e) => ({
              key: westernElementKey(e),
              name: t(`charts.wc.${e}` as MessageKey),
              n: counts.elements[e],
            })),
          },
          {
            id: 'modalities',
            rows: WESTERN_MODALITIES.map((m) => ({
              key: westernModalityKey(m),
              name: t(`charts.wc.${m}` as MessageKey),
              n: counts.modalities[m],
            })),
          },
        ] as const)
      : [],
  );
  const caption = $derived(t('charts.wc.caption', { count: counts?.total ?? 0 }));
</script>

{#if counts}
  <ScrollRegion label={caption} hint={t('charts.scroll')}>
    <table class="calc counts">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{t('charts.wc.group')}</th>
          <th scope="col">{t('charts.wc.count')}</th>
        </tr>
      </thead>
      {#each groups as g (g.id)}
        <tbody data-group={g.id}>
          <tr class="head">
            <th scope="rowgroup" colspan="2">{t(`charts.wc.${g.id}` as MessageKey)}</th>
          </tr>
          {#each g.rows as r (r.key)}
            <tr data-key={r.key}>
              <th scope="row">{r.name}</th>
              <td class="n">
                {r.n}
                <span class="bar" aria-hidden="true">
                  {#each { length: r.n } as _, i (i)}<span class="pip"></span>{/each}
                </span>
              </td>
            </tr>
          {/each}
        </tbody>
      {/each}
    </table>
  </ScrollRegion>
{/if}

<style>
  /* The details block is `.visually-hidden` when written details are off, and that utility does not wrap: the caption would
     widen the table past a phone. */
  .counts,
  th[scope='col'] {
    white-space: normal;
  }
  .head th {
    font-weight: var(--fw-semibold);
    background: var(--c-paper-sunken);
  }
  .n {
    font-variant-numeric: tabular-nums;
  }
  /* One pip per body: the bar is as long as the count, not scaled to anything. */
  .bar {
    white-space: nowrap;
    margin-inline-start: var(--sp-2);
  }
  .pip {
    display: inline-block;
    width: 0.7rem;
    height: 0.7rem;
    margin-inline-end: 2px;
    border-radius: 2px;
    background: var(--c-accent);
    vertical-align: middle;
  }
  @media (forced-colors: active) {
    .pip {
      background: CanvasText;
    }
  }
</style>
