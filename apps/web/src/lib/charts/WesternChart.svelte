<script lang="ts">
  // The western natal chart (SPEC §12.6, ADR-0051, ADR-0055): the bodies, the houses and angles when the birth
  // place is known, the aspects within the orbs, a drawn wheel (a second view of the same numbers) and the
  // planets of the as-of date against the natal chart. The tables are the source of truth. When something is
  // missing the page says what and where to fix it; it never guesses. Nothing here interprets the chart.
  // The wheel is always drawn (planets only without a birth place). One switch chooses between names on the wheel
  // with all the written details, and symbols only; the details then stay in the page for screen readers.
  import type { HousesState, WesternPayload } from '@seshatlas/core';
  import Switch from '../components/Switch.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { userKey } from '../storage.js';
  import AspectsTable from './AspectsTable.svelte';
  import ChartWheel from './ChartWheel.svelte';
  import CountsTable from './CountsTable.svelte';
  import HousesTable from './HousesTable.svelte';
  import { aspectName, bodyName, pickName } from './labels.js';
  import { chartLang, chartT } from './language.js';
  import PositionsTable from './PositionsTable.svelte';
  import WesternBlocks from './WesternBlocks.svelte';

  interface Props {
    payload: WesternPayload;
    asOf: string;
    /** Where the birth place is edited (the entity's edit page, `#birth`). */
    birthHref?: string | undefined;
    /** The server's typed state of the houses (`latitude_missing` ...); the payload's own reason is the fallback. */
    houseState?: HousesState | null | undefined;
    /** The print view: the written details are always there and the switch is not offered. */
    print?: boolean;
  }
  let { payload, asOf, birthHref, houseState, print = false }: Props = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  const KEY = 'seshatlas.charts.western.details';
  let details = $state(true);
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  try {
    if (!print && globalThis.localStorage?.getItem(userKey(KEY)) === '0') details = false;
  } catch {
    // Storage can be blocked; the details are shown.
  }
  function remember(on: boolean) {
    try {
      globalThis.localStorage?.setItem(userKey(KEY), on ? '1' : '0');
    } catch {
      // Not remembered; nothing else depends on it.
    }
  }

  const labels = $derived(payload.labels);
  const natal = $derived(payload.natal?.status === 'ok' ? payload.natal : null);
  const houses = $derived(natal?.houses.status === 'ok' ? natal.houses : null);
  // Why there are no houses: the server's typed state first, else what the payload says (`location_required` = no place).
  const missing = $derived.by(() => {
    if (!natal || houses) return null;
    if (houseState?.status === 'unavailable') return houseState.reason;
    return natal.houses.status === 'unavailable' ? natal.houses.reason : null;
  });
  const fixable = $derived(
    missing === 'latitude_missing' ||
      missing === 'longitude_missing' ||
      missing === 'location_required',
  );

  // A label from the settings catalog; a value this version does not know stays as it is.
  const word = (prefix: string, v: string | null | undefined): string => {
    if (!v) return '';
    const key = `${prefix}${v}` as MessageKey;
    const text = t(key);
    return text === key ? v : text;
  };
  const systemName = (id: string) => word('charts.house.', id);

  const options = $derived.by(() => {
    const o = payload.options;
    const out: string[] = [];
    const used = houses?.used;
    out.push(
      `${t('charts.set.houseSystem')}: ${
        used && used !== o.houses
          ? t('charts.we.usedAs', { system: systemName(o.houses), used: systemName(used) })
          : systemName(o.houses)
      }`,
    );
    let zodiac = word('charts.set.zodiac.', o.zodiac);
    if (o.zodiac === 'sidereal' && o.ayanamsa) {
      const deg = o.ayanamsa_degrees?.natal ?? o.ayanamsa_degrees?.as_of;
      zodiac += `, ${
        deg === undefined
          ? word('charts.ayanamsa.', o.ayanamsa)
          : t('charts.we.siderealShift', {
              ayanamsa: word('charts.ayanamsa.', o.ayanamsa),
              degrees: deg.toFixed(2),
            })
      }`;
    }
    out.push(`${t('charts.set.zodiac')}: ${zodiac}`);
    out.push(`${t('charts.set.node')}: ${word('charts.set.node.', o.node)}`);
    out.push(`${t('charts.set.lilith')}: ${word('charts.set.lilith.', o.lilith)}`);
    out.push(`${t('charts.set.orbPreset')}: ${pickName(labels?.preset, lang()) ?? o.orb_preset}`);
    out.push(`${t('charts.set.minor')}: ${t(o.minor_aspects ? 'charts.yes' : 'charts.no')}`);
    out.push(`${t('charts.we.pack')}: ${o.pack ?? t('charts.we.packBuiltIn')}`);
    const e = payload.ephemeris;
    if (e) out.push(`${t('charts.we.ephemeris')}: ${e.backend} ${e.version} (${e.data})`);
    return out.join('; ');
  });
  const orbs = $derived(
    Object.entries(payload.options.orbs)
      .map(([k, v]) => `${aspectName(labels, k, lang())} ${v}°`)
      .join(', ') || (payload.options.body_orbs ? t('charts.we.orbsByBody') : ''),
  );

  // Bodies the chart could not place, each with the reason (natal and transit lists, once per body).
  const left = $derived.by(() => {
    const seen = new Set<string>();
    const out: { id: string; reason: string }[] = [];
    for (const u of [...(natal?.unavailable ?? []), ...(payload.transit_unavailable ?? [])]) {
      if (seen.has(u.id)) continue;
      seen.add(u.id);
      out.push({ id: u.id, reason: u.reason });
    }
    return out;
  });
</script>

<div class="chart">
  {#if payload.ephemeris?.degraded}<p class="note">{t('charts.we.degraded')}</p>{/if}
  {#if natal}
    {#if missing}
      <div class="note" role="note">
        <p>{t('charts.we.houseState', { reason: missing })}</p>
        {#if fixable && birthHref}<p><a href={birthHref}>{t('charts.fix.place')}</a></p>{/if}
      </div>
    {:else if houses?.fallback === 'polar_latitude'}
      <p class="note">{t('charts.we.polar', { system: systemName(houses.system) })}</p>
    {/if}
    {#if !print}<Switch label={t('charts.we.detailsToggle')} bind:checked={details} onchange={remember} />{/if}
    <ChartWheel {payload} minimal={!details} tableId="{uid}-tables" />
  {:else}
    <p class="meta">{t('charts.we.natalMissing')}</p>
  {/if}
  <!-- Off: the written details stay in the page, out of sight, so a screen reader still reads every number. -->
  <div class="details" id="{uid}-tables" class:visually-hidden={natal && !details}>
    {#if natal}
      {#if houses}
        <HousesTable
          cusps={houses.cusps}
          caption={t('charts.we.housesCaption', { system: systemName(houses.used) })}
        />
        {#if natal.angles.length}
          <PositionsTable positions={natal.angles} caption={t('charts.we.angles')} {labels} />
        {/if}
      {/if}
      <PositionsTable positions={natal.bodies} caption={t('charts.we.natal')} {labels} />
      <CountsTable {payload} />
      {#if left.length}
        <div>
          <h4>{t('charts.we.left')}</h4>
          <ul>
            {#each left as u (u.id)}
              <li>{t('charts.we.leftItem', { name: bodyName(labels, u.id, lang()), reason: u.reason })}</li>
            {/each}
          </ul>
        </div>
      {/if}
      <AspectsTable aspects={natal.aspects} caption={t('charts.we.aspects')} {labels} />
      <WesternBlocks lots={natal.lots} patterns={natal.patterns} parallels={natal.parallels} fixedStars={natal.fixed_stars} {labels} />
    {/if}
    <PositionsTable positions={payload.transit} caption={t('charts.we.transit', { date: asOf })} {labels} />
    {#if payload.transit_to_natal}
      <AspectsTable aspects={payload.transit_to_natal} caption={t('charts.we.transitAspects')} transit {labels} />
    {/if}
    <p class="meta">{t('charts.options')}: {options}</p>
    {#if orbs}<p class="meta">{t('charts.we.orbs')}: {orbs}</p>{/if}
  </div>
</div>

<style>
  .chart {
    position: relative; /* the hidden details are laid out at the width of the chart */
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .details {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  /* shortcut: at the chart's width (not the utility's 1px) so wide tables lay out as they do on screen and a table
     that fits is not given a keyboard stop; one that overflows still has an invisible stop, upgrade if that is seen. */
  .details.visually-hidden {
    width: 100%;
    margin: 0;
  }
  .note {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-line);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .note a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  h4 {
    font-size: var(--fs-md);
    margin-bottom: var(--sp-1);
  }
  ul {
    margin: 0;
    padding-inline-start: 1.4em;
    font-size: var(--fs-sm);
  }
</style>
