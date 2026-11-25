<script lang="ts">
  // The extra natal blocks of the western chart (SPEC §12.4, MM.4b): the Arabic lots, the aspect patterns, the declination
  // parallels and the fixed stars. Each is in the payload only while its option is on. They are tables of what was calculated, under the pack's own
  // names, with the line of what the pack rests on; a block that could not be calculated says why in plain words. A lot, a pattern
  // a parallel or a star is named and nothing says what it means: no meaning, no strength, no verdict (P2).
  import type {
    WesternLots,
    WesternParallels,
    WesternPatterns,
    WesternStars,
  } from '@seshatlas/core';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { aspectName, bodyName, pickName, type WesternLabels } from './labels.js';
  import { chartLang, chartT } from './language.js';

  let {
    lots,
    patterns,
    parallels,
    fixedStars,
    labels,
  }: {
    lots?: WesternLots | undefined;
    patterns?: WesternPatterns | undefined;
    parallels?: WesternParallels | undefined;
    fixedStars?: WesternStars | undefined;
    labels?: WesternLabels;
  } = $props();
  const t = chartT();
  const lang = chartLang();

  // The pack's names are in `labels` (English only in the built-in pack, shown as they are); an id with no name stays as it is.
  const lotName = (id: string) => pickName(labels?.lots?.[id], lang()) ?? id;
  const patternName = (id: string) => pickName(labels?.patterns?.[id], lang()) ?? id;
  // A formula operand is a lot listed earlier in the pack, else a body or an angle.
  const operand = (id: string) => (labels?.lots?.[id] ? lotName(id) : bodyName(labels, id, lang()));
  const signed = (d: number) => `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}`;
  const starName = (id: string) => pickName(labels?.stars?.[id], lang()) ?? id;
</script>

{#snippet restsOn(source: string)}
  {#if source}<p class="meta">{t('charts.we.restsOn', { source })}</p>{/if}
{/snippet}

{#snippet left(items: readonly { id: string; reason: string }[], name: (id: string) => string)}
  {#if items.length}
    <div>
      <p class="sub">{t('charts.we.blockLeft')}</p>
      <ul>
        {#each items as u (u.id)}
          <li>{t('charts.we.leftItem', { name: name(u.id), reason: u.reason })}</li>
        {/each}
      </ul>
    </div>
  {/if}
{/snippet}

{#if lots}
  <div class="block" data-block="lots">
    <h4>{t('charts.we.lots')}</h4>
    {#if lots.status !== 'ok'}
      <p class="note" role="note">{t('charts.we.lots.state', { reason: lots.reason })}</p>
    {:else}
      <p class="meta">{t('charts.we.lotSet', { name: pickName(labels?.lot_set, lang()) ?? lots.lot_set })}</p>
      <p class="meta">
        {t('charts.we.lotSect', {
          chart: lots.sect.chart,
          rule: pickName(labels?.sect_rule, lang()) ?? lots.sect.rule,
        })}
      </p>
      {#if lots.lots.length}
        <ScrollRegion label={t('charts.we.lotsCaption')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption>{t('charts.we.lotsCaption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.we.lot')}</th>
                <th scope="col">{t('charts.we.formula')}</th>
                <th scope="col">{t('charts.we.sign')}</th>
                <th scope="col">{t('charts.we.degree')}</th>
                <th scope="col">{t('charts.we.house')}</th>
              </tr>
            </thead>
            <tbody>
              {#each lots.lots as l (l.lot)}
                <tr>
                  <th scope="row">{lotName(l.lot)}</th>
                  <td>{operand(l.plus)} + {operand(l.add)} - {operand(l.subtract)}</td>
                  <td>{t(`sky.sign.${l.sign}`)}</td>
                  <td>{t('charts.we.deg', { degree: l.degree.toFixed(2) })}</td>
                  <td>{l.house}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
      {:else}
        <p class="meta">{t('charts.we.noLots')}</p>
      {/if}
      {@render left(lots.unavailable, lotName)}
      {@render restsOn(lots.source)}
    {/if}
  </div>
{/if}

{#if patterns}
  <div class="block" data-block="patterns">
    <h4>{t('charts.we.patterns')}</h4>
    {#if patterns.status !== 'ok'}
      <p class="note" role="note">{t('charts.we.patterns.state', { reason: patterns.reason })}</p>
    {:else}
      {#if patterns.found.length}
        <ScrollRegion label={t('charts.we.patternsCaption')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption>{t('charts.we.patternsCaption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.we.pattern')}</th>
                <th scope="col">{t('charts.we.members')}</th>
                <th scope="col">{t('charts.we.formedBy')}</th>
              </tr>
            </thead>
            <tbody>
              {#each patterns.found as f, i (`${i}-${f.pattern}`)}
                <tr>
                  <th scope="row">{patternName(f.pattern)}</th>
                  <td>{f.bodies.map((b) => bodyName(labels, b, lang())).join(', ')}</td>
                  <td>
                    {#if f.sign}
                      {t('charts.we.sameSign', { sign: t(`sky.sign.${f.sign}`) })}
                    {:else}
                      {f.aspects
                        .map(
                          (a) =>
                            `${bodyName(labels, a.a, lang())} ${aspectName(labels, a.aspect, lang())} ${bodyName(labels, a.b, lang())} ${t('charts.we.deg', { degree: a.orb.toFixed(2) })}`,
                        )
                        .join('; ')}
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
      {:else}
        <p class="meta">{t('charts.we.noPatterns')}</p>
      {/if}
      {#if patterns.not_searched.length}
        <div>
          <p class="sub">{t('charts.we.notSearched')}</p>
          <ul>
            {#each patterns.not_searched as n (n.pattern)}
              <li>
                {t('charts.we.notSearchedItem', {
                  name: patternName(n.pattern),
                  count: n.aspects.length,
                  aspects: n.aspects
                    .map((a) => aspectName(labels, a, lang()).toLocaleLowerCase(lang()))
                    .join(', '),
                })}
              </li>
            {/each}
          </ul>
        </div>
      {/if}
      {@render restsOn(patterns.source)}
    {/if}
  </div>
{/if}

{#if parallels}
  <div class="block" data-block="parallels">
    <h4>{t('charts.we.parallels')}</h4>
    {#if parallels.status !== 'ok'}
      <p class="note" role="note">{t('charts.we.parallels.state', { reason: parallels.reason })}</p>
    {:else}
      <p class="meta">{t('charts.we.parallelsOrb', { degree: parallels.orb.toFixed(2) })}</p>
      <p class="meta">{t('charts.we.obliquity', { degree: parallels.obliquity.toFixed(4) })}</p>
      {#if parallels.declinations.length}
        <ScrollRegion label={t('charts.we.declinations')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption>{t('charts.we.declinations')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.we.body')}</th>
                <th scope="col">{t('charts.we.declination')}</th>
                <th scope="col">{t('charts.we.oob')}</th>
              </tr>
            </thead>
            <tbody>
              {#each parallels.declinations as d (d.body)}
                <tr>
                  <th scope="row">{bodyName(labels, d.body, lang())}</th>
                  <td>{t('charts.we.deg', { degree: signed(d.declination) })}</td>
                  <td>{d.out_of_bounds ? t('charts.we.yes') : ''}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
        <p class="meta">{t('charts.we.oobNote')}</p>
      {/if}
      {#if parallels.pairs.length}
        <ScrollRegion label={t('charts.we.pairs')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption>{t('charts.we.pairs')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.we.first')}</th>
                <th scope="col">{t('charts.we.kind')}</th>
                <th scope="col">{t('charts.we.second')}</th>
                <th scope="col">{t('charts.we.orb')}</th>
              </tr>
            </thead>
            <tbody>
              {#each parallels.pairs as p (`${p.a}-${p.kind}-${p.b}`)}
                <tr>
                  <th scope="row">{bodyName(labels, p.a, lang())}</th>
                  <td>{t(`charts.we.kind.${p.kind}`)}</td>
                  <td>{bodyName(labels, p.b, lang())}</td>
                  <td>{t('charts.we.deg', { degree: p.orb.toFixed(2) })}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
      {:else}
        <p class="meta">{t('charts.we.noPairs')}</p>
      {/if}
      {@render left(parallels.unavailable, (id) => bodyName(labels, id, lang()))}
      {@render restsOn(parallels.source)}
    {/if}
  </div>
{/if}

{#if fixedStars}
  <div class="block" data-block="fixed_stars">
    <h4>{t('charts.we.stars')}</h4>
    {#if fixedStars.status !== 'ok'}
      <p class="note" role="note">{t('charts.we.stars.state', { reason: fixedStars.reason })}</p>
    {:else}
      <p class="meta">{t('charts.we.starSet', { name: pickName(labels?.star_set, lang()) ?? fixedStars.star_set })}</p>
      <p class="meta">
        {t('charts.we.starOrbs', {
          row: fixedStars.orb_row,
          orbs: Object.entries(fixedStars.orbs)
            .sort(([a], [b]) => Number(a) - Number(b))
            .map(([k, v]) => `${k}: ${t('charts.we.deg', { degree: v.toFixed(2) })}`)
            .join(', '),
        })}
      </p>
      {#if fixedStars.conjunctions.length}
        <ScrollRegion label={t('charts.we.starsCaption')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption>{t('charts.we.starsCaption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.we.star')}</th>
                <th scope="col">{t('charts.we.sign')}</th>
                <th scope="col">{t('charts.we.degree')}</th>
                <th scope="col">{t('charts.we.latitude')}</th>
                <th scope="col">{t('charts.we.magnitude')}</th>
                <th scope="col">{t('charts.we.magClass')}</th>
                <th scope="col">{t('charts.we.body')}</th>
                <th scope="col">{t('charts.we.difference')}</th>
                <th scope="col">{t('charts.we.orb')}</th>
              </tr>
            </thead>
            <tbody>
              {#each fixedStars.conjunctions as c (`${c.star}-${c.body}`)}
                <tr>
                  <th scope="row">{starName(c.star)}</th>
                  <td>{t(`sky.sign.${c.sign}`)}</td>
                  <td>{t('charts.we.deg', { degree: c.degree.toFixed(2) })}</td>
                  <td>{t('charts.we.deg', { degree: signed(c.latitude) })}</td>
                  <td>{c.mag.toFixed(2)}</td>
                  <td>{c.magnitude_class}</td>
                  <td>{bodyName(labels, c.body, lang())}</td>
                  <td>{t('charts.we.deg', { degree: signed(c.difference) })}</td>
                  <td>{t('charts.we.deg', { degree: c.orb.toFixed(2) })}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
      {:else}
        <p class="meta">{t('charts.we.noStars')}</p>
      {/if}
      {@render left(fixedStars.unavailable, starName)}
      {@render restsOn(fixedStars.source)}
    {/if}
  </div>
{/if}

<style>
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .note {
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-line);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  h4 {
    font-size: var(--fs-md);
    margin: 0;
  }
  .sub {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  ul {
    margin: 0;
    padding-inline-start: 1.4em;
    font-size: var(--fs-sm);
  }
  th[scope='col'] {
    white-space: normal;
  }
</style>
