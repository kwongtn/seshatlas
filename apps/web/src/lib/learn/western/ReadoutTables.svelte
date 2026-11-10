<script lang="ts">
  // The readout beside the wheel (plan 5.1, 7): positions and aspects as tables. They are the accessible text alternative of the
  // wheel, so they say everything it draws: sign and degree to the second, house, speed with the retrograde in words, how far each
  // body moved since the committed chart, and for each aspect its orb, its tightness in words and in a line sample, and whether it
  // is applying or separating. Cells that changed at the last stop are marked (a short highlight, and the word "changed" for a
  // reader of the table). Numbers are interpolated while a control moves; the tag says so, and says when they are the server's own.

  import { aspectName, bodyName } from '../../charts/labels.js';
  import { chartLang, chartT } from '../../charts/language.js';
  import Hint from '../../help/Hint.svelte';
  import type { MessageKey } from '../../i18n/index.svelte.js';
  import { t } from '../../i18n/index.svelte.js';
  import ScrollRegion from '../../methods/ScrollRegion.svelte';
  import { dmsText, speedText } from './format.js';
  import type { WesternLab } from './lab.svelte.js';
  import type { Band } from './readout.js';
  import { siderealClock } from './readout.js';

  let { lab, id }: { lab: WesternLab; id: string } = $props();
  const tc = chartT();
  const lang = chartLang();

  const view = $derived(lab.view);
  const labels = $derived(view?.payload.labels);
  const name = (b: string) => bodyName(labels, b, lang());
  const sign = (s: string) => tc(`sky.sign.${s}` as MessageKey);
  const moved = $derived(new Map((view?.moved ?? []).map((m) => [m.body, m])));
  const showMoved = $derived(lab.ghostOn && lab.committed !== undefined);
  const formed = $derived(new Set((lab.changes?.formed ?? []).map((a) => a.key)));
  const sample: Record<Band, { w: number; dash: string | undefined }> = {
    tight: { w: 3.5, dash: undefined },
    medium: { w: 2, dash: undefined },
    wide: { w: 1, dash: '6 4' },
  };
  const num = (n: number) => n.toFixed(2);
  const clock = (h: { hours: number; minutes: number; seconds: number }) =>
    [h.hours, h.minutes, h.seconds].map((x) => String(x).padStart(2, '0')).join(':');

  function movedText(m: NonNullable<ReturnType<typeof moved.get>>): string {
    if (m.presence === 'reference_only') return t('learn.west.moved.refOnly');
    if (m.presence === 'live_only') return t('learn.west.moved.liveOnly');
    if (!m.arc || m.arc.sign === 0) return t('learn.west.moved.none');
    const p = {
      sign: m.arc.sign < 0 ? '-' : '+',
      degrees: m.arc.degrees,
      minutes: m.arc.minutes,
      seconds: m.arc.seconds,
    };
    return t(m.exactSeconds ? 'learn.west.moved.exact' : 'learn.west.moved.rounded', p);
  }
</script>

{#snippet cell(key: string, text: string)}
  <td class="cell" class:changed={lab.changed.has(key)}>
    {text}{#if lab.changed.has(key)}<span class="visually-hidden"> ({t('learn.west.changed')})</span>{/if}
  </td>
{/snippet}

<div class="readout" class:still={lab.motion.reduced} aria-busy={lab.held ? 'true' : 'false'} data-testid="readout" {id}>
  <p class="tag">
    <span class="pill" data-source={lab.isExact ? 'exact' : 'interpolated'}>
      {t('learn.west.tag.label', {
        tag: lab.isExact ? t('learn.west.tag.exact') : t('learn.west.tag.interpolated'),
      })}
    </span>
    <span class="note">{t('learn.west.tag.note')}</span>
    <Hint term="app:learn-settle" subject="chart" />
  </p>
  {#if view}
    <ScrollRegion label={t('learn.west.table.positions')}>
      <table class="calc">
        <caption>{t('learn.west.table.positions')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('learn.west.col.body')}</th>
            <th scope="col">{t('learn.west.col.place')}</th>
            <th scope="col">{t('learn.west.col.house')}</th>
            <th scope="col">{t('learn.west.col.speed')}</th>
            {#if showMoved}<th scope="col">{t('learn.west.col.moved')}</th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each view.readout.bodies as b (b.id)}
            <tr data-body={b.id}>
              <th scope="row">{name(b.id)}</th>
              {@render cell(
                `body.${b.id}.place`,
                t('learn.west.cell.sign', { sign: sign(b.dms.sign), dms: dmsText(b.dms) }),
              )}
              {@render cell(`body.${b.id}.house`, b.house === undefined ? '' : String(b.house))}
              {@render cell(
                `body.${b.id}.speed`,
                b.speed === undefined
                  ? ''
                  : t(b.retrograde ? 'learn.west.cell.retro' : 'learn.west.cell.direct', {
                      speed: speedText(b.speed),
                    }),
              )}
              {#if showMoved}
                <td class="cell" data-moved={b.id}>{moved.get(b.id) ? movedText(moved.get(b.id) as NonNullable<ReturnType<typeof moved.get>>) : ''}</td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
    {#if view.readout.aspects.length}
      <ScrollRegion label={t('learn.west.table.aspects')}>
        <table class="calc">
          <caption>{t('learn.west.table.aspects')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('learn.west.col.pair')}</th>
              <th scope="col">{t('learn.west.col.aspect')}</th>
              <th scope="col">{t('learn.west.col.orb')}</th>
              <th scope="col">{t('learn.west.col.tightness')}</th>
              <th scope="col">{t('learn.west.col.motion')}</th>
              <th scope="col">{t('learn.west.col.status')}</th>
            </tr>
          </thead>
          <tbody>
            {#each view.readout.aspects as a (a.key)}
              <tr data-aspect={a.key}>
                <th scope="row">{name(a.a)} / {name(a.b)}</th>
                <td>{aspectName(labels, a.aspect, lang())}</td>
                {@render cell(`aspect.${a.key}.orb`, `${num(a.orb)}°`)}
                <td class="cell" class:changed={lab.changed.has(`aspect.${a.key}.motion`)}>
                  <svg class="sample" viewBox="0 0 36 8" aria-hidden="true" focusable="false">
                    <line
                      x1="2"
                      y1="4"
                      x2="34"
                      y2="4"
                      stroke="currentColor"
                      stroke-width={sample[a.band].w}
                      stroke-dasharray={sample[a.band].dash}
                    />
                  </svg>
                  {Number.isFinite(a.limit)
                    ? t('learn.west.tight', {
                        band: t(`learn.west.band.${a.band}` as MessageKey),
                        orb: `${num(a.orb)}°`,
                        limit: `${num(a.limit)}°`,
                      })
                    : t('learn.west.tight.open', {
                        band: t(`learn.west.band.${a.band}` as MessageKey),
                        orb: `${num(a.orb)}°`,
                      })}
                </td>
                {@render cell(
                  `aspect.${a.key}.motion`,
                  t(`learn.west.motion.${a.motion}` as MessageKey),
                )}
                <td>{formed.has(a.key) ? t('learn.west.status.formed') : ''}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {/if}
    {#if view.ramc !== undefined}
      <p class="note" data-testid="ramc">
        {t('learn.west.ramc', { time: clock(siderealClock(view.ramc)), angle: view.ramc.toFixed(2) })}
      </p>
    {/if}
    {#if view.moonBand}
      <p class="note" data-testid="moon-band">
        {t('learn.west.moonBand', {
          from: `${sign(view.moonBand.from.sign)} ${dmsText(view.moonBand.from)}`,
          to: `${sign(view.moonBand.to.sign)} ${dmsText(view.moonBand.to)}`,
          span: view.moonBand.span.toFixed(1),
        })}
      </p>
    {/if}
    {#if lab.changes?.lost.length}
      <div class="lost">
        <h4>{t('learn.west.table.lost')}</h4>
        <ul>
          {#each lab.changes.lost as a (a.key)}
            <li>
              {name(a.a)} / {aspectName(labels, a.aspect, lang())} / {name(a.b)}: {t('learn.west.status.lost')}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  {/if}
</div>

<style>
  .readout {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .tag {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2) var(--sp-3);
    margin: 0;
    font-size: var(--fs-sm);
  }
  .pill {
    padding: 0 var(--sp-2);
    border: 1px solid var(--c-line);
    border-radius: var(--r-sm, 4px);
    font-weight: var(--fw-medium);
  }
  .pill[data-source='exact'] {
    border-style: solid;
    border-width: 2px;
  }
  .pill[data-source='interpolated'] {
    border-style: dashed;
  }
  .note {
    color: var(--c-ink-muted);
  }
  th[scope='col'] {
    white-space: normal;
  }
  .sample {
    display: inline-block;
    width: 2.25rem;
    height: 0.6rem;
    vertical-align: middle;
    margin-inline-end: var(--sp-1);
  }
  /* The hidden "(changed)" in a marked cell is absolutely positioned: its box must be the cell's, inside the scrolling table, or a cell far to
     the right makes the whole page scroll sideways (WCAG 1.4.10; the same cause as ADR-0087 finding 2). Only a marked cell has the word, so
     only a marked cell is positioned (the readout has about a hundred cells and is redrawn every frame of a drag). */
  .cell.changed {
    position: relative;
    background: var(--c-accent-soft, color-mix(in srgb, var(--c-accent) 18%, transparent));
    box-shadow: inset 3px 0 0 var(--c-accent);
    animation: lab-flash 900ms ease-out;
  }
  @keyframes lab-flash {
    from {
      background: color-mix(in srgb, var(--c-accent) 35%, transparent);
    }
  }
  /* Reduced motion (the system setting, or the lab's own switch): the mark stays, with no fade, until the next stop clears it. */
  @media (prefers-reduced-motion: reduce) {
    .cell.changed {
      animation: none;
    }
  }
  .still .cell.changed {
    animation: none;
  }
  .lost h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-md);
  }
  .lost ul {
    margin: 0;
    padding-inline-start: 1.4em;
    font-size: var(--fs-sm);
  }
</style>
