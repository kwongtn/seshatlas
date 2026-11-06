<script lang="ts">
  // 天体图, the sky at birth: the Sun, the Moon and the five planets (whose Chinese names 水金火木土 carry the five
  // elements) on a ring of the 12 month branches and the 24 solar terms, in the Chinese south-up layout. The positions
  // come from the western chart the page already fetched (tropical longitudes; a sidereal chart is brought to the tropical
  // ecliptic with its natal ayanamsa). It only states positions. The SVG is hidden from assistive technology: the table
  // under it holds every number.
  import { type BaziPayload, solarTermEn, type WesternPayload } from '@seshatlas/core';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import {
    locate,
    MONTH_BRANCHES,
    SKY_R,
    SOLAR_TERMS,
    sectorStart,
    skyAngle,
    skyOf,
    termLongitude,
  } from './bazi-sky.js';
  import { baziWords } from './bazi-words.js';
  import { bodyName } from './labels.js';
  import StackedRows from './StackedRows.svelte';
  import {
    BODY_GLYPHS,
    CX,
    CY,
    layoutBodies,
    polar,
    radialLabel,
    SIZE,
    sectorPath,
    shortName,
  } from './wheel.js';

  let { payload, western }: { payload: BaziPayload; western?: WesternPayload | null | undefined } =
    $props();
  const uid = $props.id();
  const { t, chart, lang: langOf, zh } = baziWords();
  const lang = $derived(langOf());

  /** Labels closer than this (degrees) are nudged apart: a text line at the inner end of a radial label. */
  const MIN_GAP = 11;

  const english = $derived(chart() === 'en');
  const bodyLabel = (id: string) => bodyName(western?.labels, id, chart());
  /** In an English chart the Chinese name is written beside the English one: 水星 carries Mercury's element. */
  const bodyGloss = (id: string) => (english ? bodyName(western?.labels, id, 'zh-CN') : '');
  const termText = (name: string) => {
    const gloss = english ? solarTermEn(name) : undefined;
    return gloss ? `${name} (${gloss})` : zh(name);
  };

  const sky = $derived(skyOf(western));
  const rows = $derived(sky.ok ? sky.bodies.map((b) => ({ ...b, ...locate(b.lon) })) : []);
  const sun = $derived(rows.find((r) => r.body === 'sun'));
  const monthBranch = $derived(payload.pillars.month.branch);
  const sidereal = $derived(western?.options.zodiac === 'sidereal');

  const ring = $derived.by(() => {
    if (!sun) return null;
    const sectors = MONTH_BRANCHES.map((branch, k) => {
      const start = sectorStart(k);
      const a0 = skyAngle(start + 30);
      const mid = polar(skyAngle(start + 15), (SKY_R.term + SKY_R.branch) / 2);
      return {
        key: branch,
        d: sectorPath(a0, a0 + 30, SKY_R.term, SKY_R.branch),
        from: polar(skyAngle(start), SKY_R.branch),
        to: polar(skyAngle(start), SKY_R.term),
        glyph: zh(branch),
        x: mid.x,
        y: mid.y,
        on: k === sun.sector,
        alt: k % 2 === 1,
      };
    });
    const terms = SOLAR_TERMS.map((name, k) => {
      const a = skyAngle(termLongitude(k));
      const at = polar(a, (SKY_R.out + SKY_R.term) / 2);
      return {
        key: name,
        text: zh(name),
        x: at.x,
        y: at.y,
        from: polar(a, SKY_R.term),
        to: polar(a, SKY_R.term + 5),
        cardinal: k % 6 === 3, // 春分 夏至 秋分 冬至
      };
    });
    const shown = layoutBodies(
      rows.map((r) => r.lon),
      MIN_GAP,
    );
    const markers = rows.map((r, i) => {
      const lon = shown[i] ?? r.lon;
      const at = polar(skyAngle(lon), SKY_R.label);
      return {
        key: r.body,
        sun: r.body === 'sun',
        text: `${BODY_GLYPHS[r.body] ?? ''} ${shortName(bodyLabel(r.body))}`.trim(),
        tickFrom: polar(skyAngle(r.lon), SKY_R.branch),
        tickTo: polar(skyAngle(r.lon), SKY_R.tick),
        link: at,
        bent: Math.abs(lon - r.lon) > 0.5,
        x: at.x,
        y: at.y,
        ...radialLabel(skyAngle(lon)),
      };
    });
    return { sectors, terms, markers };
  });

  const pos = (lon: number) => `${lon.toFixed(2)}°`;
  const cards = $derived(
    rows.map((r) => ({
      key: r.body,
      title: bodyLabel(r.body),
      side: bodyGloss(r.body) || undefined,
      plainTitle: english,
      rows: [
        [t('charts.bzs.lon'), pos(r.lon), true],
        [t('charts.bzs.branch'), zh(r.branch)],
        [t('charts.bzs.term'), termText(r.termName)],
      ] as [string, string, boolean?][],
    })),
  );
  const noteKey = $derived(
    sky.ok
      ? null
      : (
          {
            western: 'charts.bzs.noWestern',
            natal: 'charts.we.natalMissing',
            ayanamsa: 'charts.bzs.noAyanamsa',
          } as const satisfies Record<string, MessageKey>
        )[sky.reason],
  );
</script>

<section aria-labelledby="{uid}-h">
  <h4 id="{uid}-h">{t('charts.bzs.title')}</h4>
  {#if noteKey}
    <p class="meta">{t(noteKey)}</p>
  {:else if ring && sun}
    <figure>
      <svg viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true" focusable="false">
        <circle class="face" cx={CX} cy={CY} r={SKY_R.out} />
        {#each ring.sectors as s (s.key)}
          <path class="sector" class:alt={s.alt} class:on={s.on} d={s.d} />
          <line class="spoke" x1={s.from.x} y1={s.from.y} x2={s.to.x} y2={s.to.y} />
          <text class="branch" x={s.x} y={s.y} dy="0.35em" text-anchor="middle" {lang}>{s.glyph}</text>
        {/each}
        <circle class="ring" cx={CX} cy={CY} r={SKY_R.term} />
        <circle class="ring" cx={CX} cy={CY} r={SKY_R.branch} />
        <circle class="ring" cx={CX} cy={CY} r={SKY_R.hub} />
        {#each ring.terms as s (s.key)}
          <line class="spoke" x1={s.from.x} y1={s.from.y} x2={s.to.x} y2={s.to.y} />
          <text class="term" class:cardinal={s.cardinal} x={s.x} y={s.y} dy="0.35em" text-anchor="middle" {lang}>{s.text}</text>
        {/each}
        {#each ring.markers as m (m.key)}
          <line class="tick" x1={m.tickFrom.x} y1={m.tickFrom.y} x2={m.tickTo.x} y2={m.tickTo.y} />
          {#if m.bent}
            <line class="tick" x1={m.tickTo.x} y1={m.tickTo.y} x2={m.link.x} y2={m.link.y} />
          {/if}
          <text
            class="lbl"
            class:sun={m.sun}
            x={m.x}
            y={m.y}
            dy="0.35em"
            text-anchor={m.anchor}
            transform="rotate({m.rotate} {m.x} {m.y})">{m.text}</text
          >
        {/each}
      </svg>
      <figcaption>{t('charts.bzs.caption')}</figcaption>
    </figure>

    <p>
      {t('charts.bzs.sun', {
        sun: bodyLabel('sun'),
        lon: sun.lon.toFixed(2),
        branch: zh(sun.branch),
        from: termText(sun.termName),
        to: termText(sun.nextTermName),
      })}
    </p>
    {#if sidereal}
      <p class="meta">{t('charts.bzs.sidereal', { degrees: String(western?.options.ayanamsa_degrees?.natal ?? '') })}</p>
    {/if}
    {#if sun.branch !== monthBranch}
      <p class="note">{t('charts.bzs.differs', { sector: zh(sun.branch), pillar: zh(monthBranch) })}</p>
    {/if}

    <StackedRows caption={t('charts.bzs.table')} {cards} {lang} />
    <div class="calc-wide">
      <ScrollRegion label={t('charts.bzs.table')} hint={t('charts.scroll')}>
        <table class="calc">
          <caption>{t('charts.bzs.table')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.we.body')}</th>
              <th scope="col">{t('charts.bzs.lon')}</th>
              <th scope="col">{t('charts.bzs.branch')}</th>
              <th scope="col">{t('charts.bzs.term')}</th>
            </tr>
          </thead>
          <tbody>
            {#each rows as r (r.body)}
              <tr>
                <th scope="row">{bodyLabel(r.body)}{#if bodyGloss(r.body)}{' '}<span lang="zh-CN">{bodyGloss(r.body)}</span>{/if}</th>
                <td>{pos(r.lon)}</td>
                <td {lang}>{zh(r.branch)}</td>
                <td {lang}>{termText(r.termName)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    </div>
  {/if}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  h4 {
    font-size: var(--fs-md);
    margin: 0;
  }
  p {
    margin: 0;
  }
  .note {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  figure {
    margin: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  svg {
    display: block;
    width: 100%;
    max-width: 34rem;
    height: auto;
    margin-inline: auto;
    font-family: var(--font-sans);
  }
  .face {
    fill: var(--c-paper-raised);
    stroke: var(--c-line-strong);
    stroke-width: 1;
  }
  .sector {
    fill: var(--c-paper-raised);
  }
  .sector.alt {
    fill: var(--c-paper-sunken);
  }
  /* The month the Sun is in. */
  .sector.on {
    fill: var(--c-accent-soft);
  }
  .ring {
    fill: none;
    stroke: var(--c-line-strong);
    stroke-width: 0.75;
  }
  .spoke {
    stroke: var(--c-ink-faint);
    stroke-width: 0.75;
  }
  .tick {
    stroke: var(--c-ink);
    stroke-width: 1;
  }
  text {
    fill: var(--c-ink);
  }
  .branch {
    font-family: var(--font-serif);
    font-size: 24px;
  }
  .term {
    font-size: 12px;
    fill: var(--c-ink-muted);
  }
  .term.cardinal {
    font-weight: var(--fw-semibold);
    fill: var(--c-ink);
  }
  .lbl {
    font-size: 13px;
    paint-order: stroke;
    stroke: var(--c-paper-raised);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  .lbl.sun {
    font-weight: var(--fw-semibold);
  }
  figcaption {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  /* Forced colours turn fills and strokes into the system's. A label's halo would then be the colour of the label
     itself (a blot), so it goes; the lines keep a system colour and the Sun's month gets a heavy outline. */
  @media (forced-colors: active) {
    .lbl {
      stroke: none;
    }
    .face,
    .sector,
    .sector.alt,
    .sector.on {
      fill: Canvas;
    }
    .sector.on {
      stroke: Highlight;
      stroke-width: 3px;
    }
    .face,
    .ring,
    .spoke,
    .tick {
      stroke: CanvasText;
    }
    text,
    .term,
    .term.cardinal {
      fill: CanvasText;
    }
  }
</style>
