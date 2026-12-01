<script lang="ts">
  // The chart at a glance on the person page (M7.4, ADR-0072, plan section 10): a small picture of the chart this viewer
  // last looked at in the Charts section (else Western, else 紫微, else 八字), three or four plain facts, a link that opens
  // the Charts section on that chart, and the honest footer. Facts and a picture only: nothing is read into the chart (P2).
  // The picture is drawn live from the same payload the Charts section gets, and only once the card scrolls into view: until
  // then nothing is fetched or computed. No thumbnail is stored anywhere. When no chart can be had the card says why, with the
  // exact link that fixes it. A trashed person gets the explanation only.
  import type { ChartReason, ChartState, EntityView } from '@seshatlas/core';
  import { buildBaziPillarsScene } from '@seshatlas/core/chartviz';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { loadLocale, type MessageKey, t } from '../i18n/index.svelte.js';
  import { baziWords } from './bazi-words.js';
  import { provideChartLangFromSettings } from './chart-lang.js';
  import { CHART_TAB } from './copy.js';
  import { chartFixes } from './fixes.js';
  import { bodyName } from './labels.js';
  import {
    chooseChart,
    lastChart,
    type Provider,
    preferredChart,
    syncLastChart,
  } from './last-chart.svelte.js';
  import { baziPayload, palacesFromSoul, westernPayload, ziweiPayload } from './payload.js';
  import SceneSvg from './SceneSvg.svelte';
  import { westernScene, ziweiScene } from './scene-words.js';
  import { chartStyle, type StyleFamily } from './style.svelte.js';

  let {
    entity,
    states,
    readonly = false,
  }: {
    entity: EntityView;
    states: readonly ChartState[];
    /** A trashed person: the explanation stays, the picture and the fetch do not. */
    readonly?: boolean;
  } = $props();
  const uid = $props.id();

  // The words of the picture and the facts are in the chart language, like the Charts section; the card's own words are not.
  const { lang } = provideChartLangFromSettings();
  const { t: tc, zh, elem, gloss, strings } = baziWords();
  $effect(() => {
    if (lang() === 'zh-TW') loadLocale('zh-TW').catch(() => {});
  });

  syncLastChart();
  const stateOf = (p: Provider) => states.find((s) => s.provider_id === p);
  const shown = $derived(preferredChart(states, lastChart.provider));

  // ---- lazy: nothing is fetched until the card is on screen ----
  let box = $state<HTMLElement>();
  let seen = $state(false);
  $effect(() => {
    if (seen || !box) return;
    // shortcut: a browser without IntersectionObserver draws at once; every browser this app supports has it.
    if (typeof IntersectionObserver === 'undefined') {
      seen = true;
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        seen = true;
        io.disconnect();
      }
    });
    io.observe(box);
    return () => io.disconnect();
  });
  const wanted = $derived(seen && !readonly && shown !== null);
  const charts = resource((signal) =>
    wanted
      ? call('GET /api/entities/:id/charts', { params: { id: entity.id }, signal })
      : Promise.resolve(null),
  );
  const chart = $derived(charts.data?.charts.find((c) => c.provider_id === shown));

  // ---- the states that explain themselves (plan section 10) ----
  const reasons = $derived.by(() => {
    const out: ChartReason[] = [];
    for (const p of ['western-astrology', 'ziwei', 'bazi'] as const) {
      const r = stateOf(p)?.reason ?? 'birth_missing';
      if (stateOf(p)?.status !== 'ok' && !out.includes(r)) out.push(r);
    }
    return out;
  });
  const approximate = $derived(shown !== null && stateOf(shown)?.approximate_time === true);

  // ---- the picture and the facts of the chart shown ----
  const we = $derived(shown === 'western-astrology' ? westernPayload(chart?.payload) : null);
  const zw = $derived(shown === 'ziwei' ? ziweiPayload(chart?.payload) : null);
  const bz = $derived(shown === 'bazi' ? baziPayload(chart?.payload) : null);

  // A wheel small enough to read as a picture: signs, planets, the major aspect lines and the angles; no grid, ring or degrees.
  const WHEEL = {
    signs: true,
    houses: true,
    angles: true,
    'aspects-major': true,
    'aspects-minor': false,
    degrees: false,
    retrograde: false,
    'aspect-grid': false,
    transit: false,
  } as const;
  // The colours of each chart's picture; a chart with no picture has no family (a new id does not compile until it says which).
  const STYLE_FAMILY: Record<Provider, StyleFamily | null> = {
    'western-astrology': 'western',
    ziwei: 'ziwei',
    bazi: 'bazi',
    mesoamerican: 'cycles',
    hebrew: 'cycles',
    'human-design': 'cycles',
    vedic: 'vedic',
    'feng-shui': 'cycles',
    numerology: 'cycles',
    gematria: null,
    kp: 'vedic',
  };
  const family = $derived(shown ? STYLE_FAMILY[shown] : null);
  const style = $derived(family ? chartStyle(family, lang()) : undefined);
  const scene = $derived.by(() => {
    try {
      if (we) return westernScene(we, tc, lang(), 'glyphs', WHEEL, style);
      if (zw) return ziweiScene(zw, tc, lang() === 'en', undefined, { style });
      if (bz)
        return buildBaziPillarsScene(bz, {
          strings: strings(),
          language: gloss(),
          ...(style ? { style } : {}),
        });
    } catch {
      // A refused text leaves the facts, which are the record, and no picture.
    }
    return null;
  });

  const natal = $derived(we?.natal?.status === 'ok' ? we.natal : null);
  const facts = $derived.by((): { label: string; value: string }[] => {
    if (we && natal) {
      const at = (id: string, list: readonly { body: string; sign: string }[]) => {
        const p = list.find((b) => b.body === id);
        return p
          ? [
              {
                label: bodyName(we.labels, id, lang()),
                value: tc(`sky.sign.${p.sign}` as MessageKey),
              },
            ]
          : [];
      };
      return [
        ...at('sun', natal.bodies),
        ...at('moon', natal.bodies),
        ...(natal.houses.status === 'ok' ? at('asc', natal.angles) : []),
      ];
    }
    if (zw) {
      const soul = palacesFromSoul(zw)[0];
      return [
        ...(soul
          ? [{ label: tc('charts.card.life'), value: `${soul.heavenlyStem}${soul.earthlyBranch}` }]
          : []),
        { label: tc('charts.zw.five'), value: zw.astrolabe.fiveElementsClass },
        { label: tc('charts.zw.soul'), value: zw.astrolabe.soul },
      ];
    }
    if (bz) {
      const dm = bz.day_master;
      const p = bz.pillars;
      return [
        {
          label: tc('charts.bz.dayMaster'),
          value: tc('charts.bz.dayMasterValue', {
            stem: zh(dm.stem),
            element: elem(dm.element),
            yinyang: zh(dm.yin_yang),
          }),
        },
        {
          label: tc('charts.bz.pillars'),
          value: [p.year, p.month, p.day, p.hour]
            .map((x) => `${zh(x.stem)}${zh(x.branch)}`)
            .join(' '),
        },
      ];
    }
    return [];
  });

  // Why a Western chart has no houses: the typed state first, else what the payload says. Planets only, then.
  const noHouses = $derived.by(() => {
    if (!we || !natal || natal.houses.status === 'ok') return null;
    const s = stateOf('western-astrology')?.houses;
    return s?.status === 'unavailable' ? s.reason : natal.houses.reason;
  });
  const placeFixable = $derived(
    noHouses === 'latitude_missing' ||
      noHouses === 'longitude_missing' ||
      noHouses === 'location_required',
  );
  const editBirth = $derived(`${resolve('/entities/[id]/edit', { id: entity.id })}#birth`);

  // "Open charts": the Charts section opens on this chart (it follows the remembered choice) and the page jumps there.
  function open() {
    if (shown) chooseChart(shown);
  }
</script>

<section class="card" aria-labelledby="{uid}-h" bind:this={box}>
  <h2 id="{uid}-h">{t('charts.card.title')}</h2>

  {#if readonly}
    <p class="meta">{t('charts.trashed')}</p>
  {:else if shown === null}
    <!-- Nothing can be drawn: say why, plainly, with the link that fixes it. No empty frame. -->
    {#each reasons as reason (reason)}
      <div class="why" role="note">
        <p>{t('charts.reason', { reason })}</p>
        <p class="links">
          {#each chartFixes(reason, entity.id) as f (f.href)}<a href={f.href}>{f.label}</a>{/each}
        </p>
      </div>
    {/each}
  {:else}
    <p class="kind">{t(CHART_TAB[shown])}</p>
    {#if charts.error && !charts.data}
      <ErrorState compact error={charts.error} onretry={charts.retry} title={t('charts.failed')} />
    {:else if !chart?.payload}
      <div class="body" aria-busy="true">
        <div class="pic"><Skeleton height="12rem" radius="var(--r-md)" label={false} /></div>
        <span class="visually-hidden" role="status">{t('charts.working')}</span>
      </div>
    {:else}
      <div class="body">
        {#if scene}<div class="pic"><SceneSvg {scene} palette={style?.palette ?? null} decorative /></div>{/if}
        <div class="side" lang={lang()}>
          <dl class="facts">
            {#each facts as f (f.label)}
              <div><dt>{f.label}</dt><dd>{f.value}</dd></div>
            {/each}
          </dl>
          {#if approximate}<p class="note">{t('charts.card.approx')}</p>{/if}
          {#if noHouses}
            <p class="note">
              {tc('charts.we.houseState', { reason: noHouses })}
              {#if placeFixable}<a href={editBirth}>{t('charts.fix.place')}</a>{/if}
            </p>
          {/if}
        </div>
      </div>
      <p class="foot">{tc('sky.footer', { provider: chart.provider_id, version: chart.provider_version ?? '' })}</p>
    {/if}
    <p class="links"><a class="open" href="#birth-charts" onclick={open}>{t('charts.card.open')}</a></p>
  {/if}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
  }
  h2 {
    font-size: var(--fs-md);
  }
  .kind {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .body {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-4) var(--sp-5);
  }
  .pic {
    flex: 0 0 auto;
    width: min(100%, 12rem);
  }
  .side {
    flex: 1 1 12rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
    gap: var(--sp-3);
    margin: 0;
  }
  .facts dt {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .facts dd {
    margin: 0;
    font-family: var(--font-serif);
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }
  .note,
  .why {
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .why {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .why p {
    margin: 0;
  }
  .foot {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
    font-style: italic;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
    margin: 0;
  }
  .links a,
  .note a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
</style>
