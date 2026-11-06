<script lang="ts">
  // 天体图, the sky at birth (ADR-0070): the core scene (`buildBaziSkyScene`) of the Sun, the Moon and the five planets on a
  // ring of the 12 month branches and the 24 solar terms, in the Chinese south-up layout, drawn and made interactive by
  // SceneFigure. The positions come from the western chart the page already fetched; the table under the picture is
  // `baziSkyRows(western)` of core, the same rows the picture is drawn from. The marks follow the longitude, and a pinned
  // body lights its month branch and its solar term. It only states positions.
  import { type BaziPayload, solarTermEn, type WesternPayload } from '@seshatlas/core';
  import { buildBaziSkyScene, layoutBodies, polar } from '@seshatlas/core/chartviz';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { bodyKey, rowText, skyNavigate } from './bazi-figure.js';
  import { baziSkyRows, SKY_R, skyAngle, skyOf } from './bazi-sky.js';
  import { baziWords } from './bazi-words.js';
  import { bodyName } from './labels.js';
  import SceneFigure from './SceneFigure.svelte';
  import StackedRows from './StackedRows.svelte';
  import { chartStyle } from './style.svelte.js';

  let { payload, western }: { payload: BaziPayload; western?: WesternPayload | null | undefined } =
    $props();
  const uid = $props.id();
  const { t, chart, lang: langOf, zh, strings } = baziWords();
  const lang = $derived(langOf());
  let pinned = $state<string | null>(null);

  const english = $derived(chart() === 'en');
  const bodyLabel = (id: string) => bodyName(western?.labels, id, chart());
  /** In an English chart the Chinese name is written beside the English one: 水星 carries Mercury's element. */
  const bodyGloss = (id: string) => (english ? bodyName(western?.labels, id, 'zh-CN') : '');
  const termText = (name: string) => {
    const g = english ? solarTermEn(name) : undefined;
    return g ? `${name} (${g})` : zh(name);
  };

  const sky = $derived(skyOf(western));
  const rows = $derived(sky.ok ? baziSkyRows(western) : null);
  const sun = $derived(rows?.find((r) => r.body === 'sun'));
  const monthBranch = $derived(payload.pillars.month.branch);
  const sidereal = $derived(western?.options.zodiac === 'sidereal');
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

  const pos = (lon: number) => `${lon.toFixed(2)}°`;
  const cards = $derived(
    (rows ?? []).map((r) => ({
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

  const style = $derived(chartStyle('bazi', chart()));
  const scene = $derived.by(() => {
    try {
      return buildBaziSkyScene(payload, western, {
        strings: strings(),
        language: chart(),
        ...(style ? { style } : {}),
      });
    } catch {
      return null; // a refused text leaves the table, which is the record, and no picture
    }
  });

  // shortcut: the scene nudges labels apart by 11 degrees (`MIN_GAP` in core's chartviz/bazi.ts); the hit box of a body is placed
  // with the same number here. A `<key>.frame` on the body groups in core would replace it.
  const MIN_GAP = 11;
  const GLYPH_RADIUS = SKY_R.label - 7;
  /** The seven bodies in longitude order, each with a hit box on its glyph (at least 24 px once drawn: SceneFigure grows it). */
  const marks = $derived.by(() => {
    if (!rows) return [];
    const shown = layoutBodies(
      rows.map((r) => r.lon),
      MIN_GAP,
    );
    return rows
      .map((r, i) => {
        const at = polar(skyAngle(shown[i] ?? r.lon), GLYPH_RADIUS);
        const card = cards[i];
        return {
          lon: r.lon,
          key: bodyKey(r.body),
          label: card ? rowText(card) : bodyLabel(r.body),
          box: { x: at.x - 11, y: at.y - 11, w: 22, h: 22 },
        };
      })
      .sort((a, b) => a.lon - b.lon);
  });
  const navigate = $derived(skyNavigate(marks.map((m) => m.key)));
</script>

<section aria-labelledby="{uid}-h">
  <h4 id="{uid}-h">{t('charts.bzs.title')}</h4>
  {#if noteKey}
    <p class="meta">{t(noteKey)}</p>
  {:else if rows && sun}
    {#if scene}
      <SceneFigure
        {scene}
        palette={style?.palette ?? null}
        caption={t('charts.bzs.caption')}
        tableId="{uid}-twin"
        {marks}
        {navigate}
        storageKey="bazi-sky"
        minWidth={340}
        maxWidth={520}
        bind:pinned
      />
    {/if}

    <!-- The text twin of the picture: the skip link leads here. -->
    <div class="twin" id="{uid}-twin">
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
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .note {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
</style>
