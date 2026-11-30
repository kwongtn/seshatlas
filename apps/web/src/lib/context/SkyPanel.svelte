<script lang="ts">
  // "Calendar and sky" (SPEC §10.1 item 11, §12.2–12.3): the 农历 date with 干支 and 节气, and the
  // moon, as the providers computed them for an instant. Each block names its provider and version
  // and says it is a calculation, not an interpretation. Recompute is safe: same input, same result.

  import PositionsTable from '../charts/PositionsTable.svelte';
  import { westernPayload } from '../charts/payload.js';
  import Button from '../components/Button.svelte';
  import { errorMessage } from '../errors.js';
  import Hint from '../help/Hint.svelte';
  import {
    formatWhen,
    i18n,
    type MessageKey,
    t,
    zhText as zh,
    zhLang,
  } from '../i18n/index.svelte.js';
  import MoonGlyph from './MoonGlyph.svelte';
  import MoonRing from './MoonRing.svelte';
  import SolarTermStrip from './SolarTermStrip.svelte';
  import {
    byProvider,
    litPercent,
    lunarDay,
    lunarPayload,
    moonPayload,
    renderedText,
    type Snapshot,
  } from './sky.js';

  interface Props {
    snapshots: readonly Snapshot[];
    /** Zone the times are shown in (the reading's, or the birth's). */
    tz: string;
    title?: string;
    /** A Beginner mode term (`app:...`) for an (i) beside the heading. */
    help?: string;
    /** Heading level of the title. */
    level?: 2 | 3;
    id?: string;
    onrecompute?: (() => Promise<unknown>) | undefined;
  }
  const uid = $props.id();
  let { snapshots, tz, title, help, level = 2, id = `sky-${uid}`, onrecompute }: Props = $props();

  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let status = $state('');

  const lunarSnap = $derived(byProvider(snapshots, 'lunar'));
  const moonSnap = $derived(byProvider(snapshots, 'moon'));
  const lunar = $derived(lunarPayload(lunarSnap));
  const moon = $derived(moonPayload(moonSnap));
  const westSnap = $derived(byProvider(snapshots, 'western-astrology'));
  const west = $derived(westernPayload(westSnap?.payload));
  const others = $derived(
    snapshots.filter(
      (s) => !(s === lunarSnap && lunar) && !(s === moonSnap && moon) && !(s === westSnap && west),
    ),
  );
  // The Traditional converter reads 丑 as 醜 (ugly); in a ganzhi or a double hour it is only ever the branch 丑 (as the 八字 tab does).
  const ganzhi = (s: string) => zh(s).replaceAll('醜', '丑');
  const when = (ts: string) => formatWhen(ts, tz, { dateStyle: 'medium', timeStyle: 'short' });

  async function recompute() {
    if (!onrecompute || busy) return;
    busy = true;
    failure = null;
    status = '';
    try {
      await onrecompute();
      status = t('sky.recomputed');
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
  }
</script>

{#snippet footer(s: Snapshot)}
  <p class="foot">{t('sky.footer', { provider: s.provider_id, version: s.provider_version })}</p>
{/snippet}

<section class="sky surface" aria-labelledby="{id}-h" {id}>
  <div class="head">
    <div class="heading">
      <svelte:element this={`h${level}`} id="{id}-h" class="title">{title ?? t('sky.title')}</svelte:element>
      {#if help}<Hint term={help} />{/if}
    </div>
    {#if onrecompute}
      <Button size="sm" variant="ghost" icon="loop" loading={busy} onclick={recompute}>{t('sky.recompute')}</Button>
    {/if}
  </div>

  {#if !snapshots.length}
    <p class="meta">{t('sky.none')}</p>
  {:else}
    <div class="blocks">
      {#if lunar && lunarSnap}
        <div class="block">
          <p class="kicker">{t('sky.lunar')}</p>
          <p class="big serif" lang={zhLang()}>{zh(lunarDay(lunar))}</p>
          <p class="sub"><span lang={zhLang()}>{ganzhi(`${lunar.ganzhi.year}年`)}</span> · {t('sky.zodiac', { animal: zh(lunar.zodiac) })}{#if lunar.date.leap_month} · <span lang={zhLang()}>{zh('闰月')}</span>{/if}</p>
          <SolarTermStrip {lunar} />
          <dl>
            <div><dt>{t('sky.ganzhi')}</dt><dd lang={zhLang()}>{ganzhi(`${lunar.ganzhi.year}年 ${lunar.ganzhi.month}月 ${lunar.ganzhi.day}日 ${lunar.ganzhi.hour}时`)}</dd></div>
            <div>
              <dt>{t('sky.term')}</dt>
              <dd><span lang={zhLang()}>{zh(lunar.solar_term.current.name)}</span> {t('sky.termSince', { when: when(lunar.solar_term.current.at) })}<br /><span class="meta">{t('sky.termNext', { name: zh(lunar.solar_term.next.name), when: when(lunar.solar_term.next.at) })}</span></dd>
            </div>
            <div><dt>{t('sky.shichen')}</dt><dd lang={zhLang()}>{ganzhi(`${lunar.shichen.branch}时`)}</dd></div>
          </dl>
          {#if lunar.options.late_zi_next_day}<p class="meta">{t('sky.lateZi')}</p>{/if}
          {@render footer(lunarSnap)}
        </div>
      {/if}
      {#if moon && moonSnap}
        <div class="block">
          <p class="kicker">{t('sky.moon')}</p>
          <div class="moon-row">
            <MoonGlyph phaseAngle={moon.phase_angle} illumination={moon.illumination} />
            <div>
              <p class="big serif">{t(`sky.phase.${moon.phase}` as MessageKey)}</p>
              <p class="sub">{t('sky.lit', { percent: litPercent(moon) })}</p>
            </div>
          </div>
          <MoonRing {moon} />
          <dl>
            <div><dt>{t('sky.prevNew')}</dt><dd>{when(moon.previous_new)}</dd></div>
            <div><dt>{t('sky.prevFull')}</dt><dd>{when(moon.previous_full)}</dd></div>
            <div><dt>{t('sky.nextFull')}</dt><dd>{when(moon.next_full)}</dd></div>
            <div><dt>{t('sky.nextNew')}</dt><dd>{when(moon.next_new)}</dd></div>
            <div><dt>{t('sky.sign')}</dt><dd>{t(`sky.sign.${moon.moon_sign}` as MessageKey)}</dd></div>
          </dl>
          {@render footer(moonSnap)}
        </div>
      {/if}
      {#if west && westSnap}
        <div class="block">
          <p class="kicker">{t('charts.we.sky')}</p>
          {#if west.transit.length}
            <PositionsTable positions={west.transit} caption={t('charts.we.transit', { date: formatWhen(westSnap.as_of, tz, { dateStyle: 'medium' }) })} labels={west.labels} />
          {:else}
            <p class="meta">{t('charts.we.noPositions')}</p>
          {/if}
          {@render footer(westSnap)}
        </div>
      {/if}
      {#each others as s (s.provider_id)}
        <div class="block">
          <p class="kicker">{s.provider_id}</p>
          <p class="raw">{renderedText(s, i18n.locale)}</p>
        </div>
      {/each}
    </div>
  {/if}
  {#if failure}<p class="error" role="alert">{errorMessage(failure)}</p>{/if}
  <span class="visually-hidden" role="status">{status}</span>
</section>

<style>
  .sky {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-4) var(--sp-5) var(--sp-5);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
  }
  .heading {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
  }
  .title {
    font-size: var(--fs-lg);
  }
  .blocks {
    display: grid;
    gap: var(--sp-5);
  }
  @media (min-width: 40rem) {
    .blocks {
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    }
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .block + .block {
    border-top: 1px solid var(--c-line);
    padding-top: var(--sp-4);
  }
  @media (min-width: 40rem) {
    .block + .block {
      border-top: 0;
      padding-top: 0;
      border-inline-start: 1px solid var(--c-line);
      padding-inline-start: var(--sp-5);
    }
  }
  .kicker {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .big {
    font-size: var(--fs-2xl);
    line-height: var(--lh-tight);
  }
  .sub {
    color: var(--c-ink-muted);
  }
  .moon-row {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  dl {
    display: grid;
    gap: var(--sp-2);
    margin: var(--sp-2) 0 0;
  }
  dl div {
    display: grid;
    grid-template-columns: minmax(6.5rem, auto) 1fr;
    gap: var(--sp-3);
  }
  dt {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  dd {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .foot {
    margin-top: auto;
    padding-top: var(--sp-2);
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
    font-style: italic;
  }
  .raw {
    white-space: pre-line;
    font-size: var(--fs-sm);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
  }
</style>
