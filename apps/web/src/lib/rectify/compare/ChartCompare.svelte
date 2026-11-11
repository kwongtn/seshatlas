<script lang="ts">
  // Two or three candidate windows side by side (MRE.7 C1, plan 6.7). Each window is drawn as ONE approximate birth, its middle minute, and the
  // charts come from the routes the app already has for typed values (`load.ts`), so nothing is stored and nothing is computed here that a
  // chart page does not. What is compared is a table: the four pillars, a 紫微 summary and the Ascendant and Midheaven at the window's two
  // ends (those two need no network). Under it, the chart page's own pictures, one window at a time. Only the windows given are charted.
  // Mechanics only (P2): no line says what a pillar, a palace or an angle means.
  import type { CaseSettings, TimeWindow } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import Button from '../../components/Button.svelte';
  import { loadArea, type MessageKey, t } from '../../i18n/index.svelte.js';
  import ScrollRegion from '../../methods/ScrollRegion.svelte';
  import { type Charts, DEFAULT_DEPS, type Deps, type Failure, loadCharts } from './load.js';
  import { anglesAt, COMPARE_MAX, drawnAt, type SignAt, signText, ziweiSummary } from './model.js';
  import Pictures from './Pictures.svelte';

  interface Props {
    windows: TimeWindow[];
    settings: CaseSettings;
    /** The network, for a test to replace; the Candidates screen never passes it. */
    deps?: Deps;
  }
  let { windows, settings, deps = DEFAULT_DEPS }: Props = $props();
  const uid = $props.id();

  const picked = $derived(windows.slice(0, COMPARE_MAX));
  const drawn = $derived(picked.map((w) => drawnAt(w, settings)));

  let ready = $state(false);
  void Promise.all([loadArea('rectifyCompare'), loadArea('charts')]).finally(() => (ready = true));

  // ---- the charts of each window, asked one window after another (the learners' routes keep a per-session budget)
  let results = $state.raw<Record<string, Charts>>({});
  let loading = $state(false);
  let tries = $state(0);
  const LOST: Failure = { kind: 'server', status: 0 };
  // Keyed on what is drawn, not on the props' identity: a parent that re-renders with the same windows does not ask again.
  const key = $derived(JSON.stringify(drawn));
  $effect(() => {
    void key;
    void tries;
    const jobs = untrack(() => picked.map((w, i) => ({ id: w.id, d: drawn[i] })));
    const ac = new AbortController();
    results = {};
    loading = jobs.some((j) => j.d);
    void (async () => {
      for (const j of jobs) {
        if (!j.d) continue;
        let c: Charts;
        try {
          c = await loadCharts(
            j.d,
            untrack(() => deps),
            ac.signal,
          );
        } catch {
          if (ac.signal.aborted) return;
          c = {
            bazi: { ok: false, error: LOST },
            ziwei: { ok: false, error: LOST },
            western: { ok: false, error: LOST },
          };
        }
        if (ac.signal.aborted) return;
        results = { ...results, [j.id]: c };
      }
      loading = false;
    })();
    return () => ac.abort();
  });

  // ---- cells
  type Cell = { text: string } | 'wait' | 'na';
  const POS = ['year', 'month', 'day', 'hour'] as const;
  const charts = (i: number): Charts | undefined => results[(picked[i] as TimeWindow).id];
  const wait = (i: number): Cell | null => (!drawn[i] ? 'na' : charts(i) ? null : 'wait');

  function pillar(i: number, k: (typeof POS)[number]): Cell {
    const w = wait(i);
    if (w) return w;
    const b = charts(i)?.bazi;
    if (!b?.ok) return 'na';
    const p = b.value.pillars[k];
    return { text: p ? p.ganzhi : t('rectify.compare.pillars.none') };
  }

  function palace(i: number, which: 'life' | 'body' | 'five'): Cell {
    const w = wait(i);
    if (w) return w;
    const z = charts(i)?.ziwei;
    if (!z?.ok) return 'na';
    const s = ziweiSummary(z.value.natal);
    if (which === 'five') return { text: s.five };
    const p = s[which];
    if (!p) return 'na';
    return {
      text: t('rectify.compare.ziwei.palace', {
        name: p.name,
        branch: p.branch,
        stars: p.stars.length ? p.stars.join('、') : t('rectify.compare.ziwei.noStars'),
      }),
    };
  }

  const sign = (s: SignAt) => signText(s, t(`sky.sign.${s.sign}` as MessageKey));

  const ANGLE = [
    ['ascStart', 'asc', 'start'],
    ['ascEnd', 'asc', 'end'],
    ['mcStart', 'mc', 'start'],
    ['mcEnd', 'mc', 'end'],
  ] as const;
  function angle(i: number, body: 'asc' | 'mc', end: 'start' | 'end'): Cell {
    const d = drawn[i];
    const w = picked[i] as TimeWindow;
    if (!d) return 'na';
    if (!d.place) return { text: t('rectify.compare.drawn.noPlace') };
    const a = anglesAt(end === 'start' ? w.start : w.end, d.place);
    const s = a?.[body];
    return { text: s ? sign(s) : t('rectify.compare.angles.polar') };
  }
  const anyPlace = $derived(drawn.some((d) => d?.place));

  // ---- what could not be drawn, in words
  const CHART_KEY = {
    bazi: 'rectify.compare.chart.bazi',
    ziwei: 'rectify.compare.chart.ziwei',
    western: 'rectify.compare.chart.western',
  } as const;
  function why(f: Failure): string {
    switch (f.kind) {
      case 'offline':
        return t('rectify.compare.fail.offline');
      case 'rate_limited':
        return t('rectify.compare.fail.rate_limited', { n: f.retryAfterS });
      case 'typed':
        return t('rectify.compare.fail.typed', { code: f.code });
      case 'server':
        return t('rectify.compare.fail.server', { status: f.status });
      case 'chart':
        return t('rectify.compare.fail.chart');
    }
  }
  const failures = $derived(
    picked.flatMap((_, i) => {
      const c = charts(i);
      if (!c) return [];
      return (['bazi', 'ziwei', 'western'] as const).flatMap((k) => {
        const p = c[k];
        return p.ok
          ? []
          : [
              t('rectify.compare.fail.row', {
                chart: t(CHART_KEY[k]),
                window: t('rectify.compare.window', { n: i + 1 }),
                reason: why(p.error),
              }),
            ];
      });
    }),
  );

  const status = $derived(
    !ready
      ? ''
      : loading
        ? t('rectify.compare.loading')
        : picked.length
          ? t('rectify.compare.done')
          : '',
  );
  const clock = (i: number) => {
    const d = drawn[i];
    return d ? t('rectify.compare.range', { from: d.clock.from, to: d.clock.to }) : '';
  };
</script>

{#snippet cell(c: Cell)}
  {#if c === 'wait'}<span aria-hidden="true">…</span>{:else if c === 'na'}<span class="na">{t('rectify.compare.na')}</span>{:else}{c.text}{/if}
{/snippet}

{#snippet head(caption: string)}
  <caption>{caption}</caption>
  <thead>
    <tr>
      <td></td>
      {#each picked as w, i (w.id)}
        <th scope="col">
          {t('rectify.compare.window', { n: i + 1 })}
          {#if drawn[i]}<br /><span class="clock">{clock(i)}</span>{/if}
        </th>
      {/each}
    </tr>
  </thead>
{/snippet}

<section class="compare" aria-labelledby="{uid}-h" data-compare>
  {#if ready}
    <h2 id="{uid}-h">{t('rectify.compare.title')}</h2>
    {#if picked.length === 0}
      <p>{t('rectify.compare.empty')}</p>
    {:else}
      <p>{t('rectify.compare.lead')}</p>
      <p class="muted">{t('rectify.compare.settings')}</p>
      {#if windows.length > COMPARE_MAX}<p class="muted">{t('rectify.compare.capped', { max: COMPARE_MAX })}</p>{/if}
    {/if}
  {/if}
  <p class="status" role="status">{status}</p>

  {#if ready && picked.length}
    <ScrollRegion label={t('rectify.compare.drawn.title')} hint={t('charts.scroll')}>
      <table class="calc">
        {@render head(t('rectify.compare.drawn.title'))}
        <tbody>
          <tr>
            <th scope="row">{t('rectify.compare.drawn.when')}</th>
            {#each drawn as d, i (picked[i]?.id)}
              <td>{d ? `${d.date} ${d.time}` : t('rectify.compare.na')}</td>
            {/each}
          </tr>
          <tr>
            <th scope="row">{t('rectify.compare.drawn.tz')}</th>
            {#each drawn as d, i (picked[i]?.id)}<td>{d?.tz ?? t('rectify.compare.na')}</td>{/each}
          </tr>
          <tr>
            <th scope="row">{t('rectify.compare.drawn.place')}</th>
            {#each drawn as d, i (picked[i]?.id)}
              <td>{d?.place ? (d.placeName ?? `${d.place.lat}, ${d.place.lon}`) : t('rectify.compare.drawn.noPlace')}</td>
            {/each}
          </tr>
          <tr>
            <th scope="row">{t('rectify.compare.drawn.gender')}</th>
            {#each drawn as d, i (picked[i]?.id)}
              <td>{d ? t(`rectify.compare.gender.${d.gender}` as MessageKey) : t('rectify.compare.na')}</td>
            {/each}
          </tr>
        </tbody>
      </table>
    </ScrollRegion>
    {#if drawn.some((d) => d === null)}<p class="muted">{t('rectify.compare.noZone')}</p>{/if}

    <ScrollRegion label={t('rectify.compare.pillars.title')} hint={t('charts.scroll')}>
      <table class="calc">
        {@render head(t('rectify.compare.pillars.title'))}
        <tbody>
          {#each POS as k (k)}
            <tr>
              <th scope="row">{t(`charts.bz.${k}` as MessageKey)}</th>
              {#each picked as w, i (w.id)}<td>{@render cell(pillar(i, k))}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>

    <ScrollRegion label={t('rectify.compare.ziwei.title')} hint={t('charts.scroll')}>
      <table class="calc">
        {@render head(t('rectify.compare.ziwei.title'))}
        <tbody>
          <tr>
            <th scope="row">{t('rectify.compare.ziwei.life')}</th>
            {#each picked as w, i (w.id)}<td>{@render cell(palace(i, 'life'))}</td>{/each}
          </tr>
          <tr>
            <th scope="row">{t('rectify.compare.ziwei.body')}</th>
            {#each picked as w, i (w.id)}<td>{@render cell(palace(i, 'body'))}</td>{/each}
          </tr>
          <tr>
            <th scope="row">{t('charts.zw.five')}</th>
            {#each picked as w, i (w.id)}<td>{@render cell(palace(i, 'five'))}</td>{/each}
          </tr>
        </tbody>
      </table>
    </ScrollRegion>

    <ScrollRegion label={t('rectify.compare.angles.title')} hint={t('charts.scroll')}>
      <table class="calc">
        {@render head(t('rectify.compare.angles.title'))}
        <tbody>
          {#each ANGLE as [key, body, end] (key)}
            <tr>
              <th scope="row">{t(`rectify.compare.angles.${key}` as MessageKey)}</th>
              {#each picked as w, i (w.id)}<td>{@render cell(angle(i, body, end))}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
    <p class="muted">{anyPlace ? t('rectify.compare.angles.note') : t('rectify.compare.angles.noPlace')}</p>

    {#if failures.length}
      <div class="fail" role="group" aria-labelledby="{uid}-fail">
        <p id="{uid}-fail"><strong>{t('rectify.compare.fail.title')}</strong></p>
        <ul>
          {#each failures as line (line)}<li>{line}</li>{/each}
        </ul>
        <Button onclick={() => tries++}>{t('rectify.compare.retry')}</Button>
      </div>
    {/if}

    <h3>{t('rectify.compare.pictures.title')}</h3>
    {#each picked as w, i (w.id)}
      {@const c = charts(i)}
      {#if c}<Pictures n={i + 1} charts={c} asOf={drawn[i]?.date ?? ''} />{/if}
    {/each}
    <div class="learn">
      <p id="{uid}-learn">{t('rectify.compare.learn.title')}</p>
      <ul aria-labelledby="{uid}-learn">
        <li><a href={resolve('/learn/bazi')}>{t('rectify.compare.learn.bazi')}</a></li>
        <li><a href={resolve('/learn/ziwei')}>{t('rectify.compare.learn.ziwei')}</a></li>
        <li><a href={resolve('/learn/western')}>{t('rectify.compare.learn.western')}</a></li>
      </ul>
    </div>
  {/if}
</section>

<style>
  .compare {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  p,
  h2,
  h3 {
    margin: 0;
  }
  .muted,
  .clock {
    color: var(--c-ink-muted);
  }
  .na {
    color: var(--c-ink-muted);
  }
  th[scope='col'] {
    white-space: normal;
  }
  .learn ul,
  .fail ul {
    margin: 0;
    padding-inline-start: 1.25rem;
  }
  .fail {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
  }
</style>
