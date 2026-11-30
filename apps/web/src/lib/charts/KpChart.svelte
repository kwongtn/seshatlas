<script lang="ts">
  // KP, Krishnamurti Paddhati (SPEC §12.17): names and numbers only, in the order of the payload: the nine bodies and, with a birth place,
  // the twelve cusps, each with its sign, degrees, nakshatra and the four lords found in the pack's table of 249 parts (sign lord, star
  // lord, sub lord and, while the option is on, sub-sub lord). Every value stands in a cell of its own. The names are the payload's `labels`
  // (the pack the chart was made with), so a stored chart reads without the pack. Nothing here says what a lord, a cusp or a body means (P2).
  // Cusps that are not shown say why in a plain sentence and are never replaced by a reading without the place. The tables are the record;
  // the page stays a table until the person chooses "Picture and table" (MM.D wave 3): the sub lord picture (the zodiac as twelve rows cut
  // into the parts of the pack's table, with the planets and the cusps marked), a figure with Beginner-mode (i) of its own, a Save button and
  // a print view, with the tables as its twin. The tab has no glossary of its own. Copy as text stays.
  import type { KpLabels, KpPayload } from '@seshatlas/core';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { readStored, writeStored } from './figure.js';
  import KpSublords from './KpSublords.svelte';
  import { chartT } from './language.js';
  import { pictureState } from './picture-state.svelte.js';

  let {
    payload,
    schoolLabel,
    birthHref,
    print = false,
  }: {
    payload: KpPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
    /** Where the birth place is edited: offered once, where the cusps are missing for want of a place. */
    birthHref?: string | undefined;
    /** The print view: the picture is always drawn above the tables and the choices are not offered. */
    print?: boolean;
  } = $props();
  const t = chartT();
  const uid = $props.id();

  // ---- the picture: the tab stays a table until the person chooses "Picture and table"; the choices are remembered per viewer ----
  const VIEW_KEY = 'seshatlas.charts.kp.view';
  const DENSITY_KEY = 'seshatlas.charts.kp.density';
  type View = 'table' | 'picture';
  const stored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T =>
    allowed.find((a) => a === readStored(key)) ?? fallback;
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let view = $state<View>(
    print ? 'picture' : stored<View>(VIEW_KEY, ['table', 'picture'], 'table'),
  );
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let density = $state<CycleDensity>(
    print ? 'labelled' : stored<CycleDensity>(DENSITY_KEY, CYCLE_DENSITIES, 'labelled'),
  );
  const DETAIL_LABEL = {
    glyphs: 'charts.pic.detail.glyphs',
    labelled: 'charts.pic.detail.labelled',
    full: 'charts.pic.detail.full',
  } as const satisfies Record<CycleDensity, MessageKey>;
  // What this picture shows now, for "Save as a picture" (the detail is its only option).
  const picture = pictureState();
  $effect(() => {
    if (picture && !print) picture.kp = { density };
  });
  $effect(() => () => {
    if (picture) picture.kp = null;
  });

  const L = $derived<Partial<KpLabels>>(payload.labels ?? {});
  const cap = (id: string) =>
    id
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  const own = (g: Record<string, string> | undefined, id: string) =>
    g && Object.hasOwn(g, id) ? g[id] : undefined;
  /** A term of the catalog, or `fallback` when this version has no such key (an id read from stored data). */
  const word = (key: string, fallback: string) => {
    const text = t(key as MessageKey);
    return text === key ? fallback : text;
  };
  /** A body or a lord: the nine are the catalog's names, any other id is the pack's own. */
  const graha = (id: string) => word(`charts.body.${id}`, own(L.lord, id) ?? cap(id));
  const lord = (id: string | null) => (id === null ? '-' : graha(id));
  const rashi = (id: string) => own(L.rashi, id) ?? cap(id);
  const nakshatra = (id: string) => own(L.nakshatra, id) ?? cap(id);
  const fixed4 = (x: number) => x.toFixed(4);
  const houseSystem = (id: string) => word(`charts.house.${id}`, id);

  type Point =
    | KpPayload['planets'][number]
    | Extract<KpPayload['cusps'], { rows: unknown }>['rows'][number];
  type Row = { key: string; head: string; p: Point };
  const planets = $derived<Row[]>(
    payload.planets.map((g) => ({ key: g.body, head: graha(g.body), p: g })),
  );
  const cusps = $derived(payload.cusps);
  const cuspRows = $derived<Row[]>(
    cusps.status === 'ok'
      ? cusps.rows.map((r) => ({ key: String(r.cusp), head: String(r.cusp), p: r }))
      : [],
  );
  const subSub = $derived(payload.options.sub_sub);

  const pack = $derived(payload.pack);
  const o = $derived(payload.options);
  const ayanamsa = $derived(
    `${word(`charts.ayanamsa.${o.ayanamsa}`, o.ayanamsa)}, ${o.ayanamsa_degrees}`,
  );
  const node = $derived(word(`charts.set.node.${o.node}`, o.node));
  const library = $derived(
    Object.entries(payload.library)
      .map(([k, v]) => `${k} ${v}`)
      .join(', '),
  );
</script>

{#snippet points(title: string, first: string, rows: readonly Row[], caption: string | undefined = undefined)}
  <ScrollRegion label={title} hint={t('charts.scroll')}>
    <table class="calc">
      <caption class:visually-hidden={caption === undefined}>{caption ?? title}</caption>
      <thead>
        <tr>
          <th scope="col">{first}</th>
          <th scope="col">{t('charts.kp.longitude')}</th>
          <th scope="col">{t('charts.kp.sign')}</th>
          <th scope="col">{t('charts.kp.degree')}</th>
          <th scope="col">{t('charts.kp.nakshatra')}</th>
          <th scope="col">{t('charts.kp.signLord')}</th>
          <th scope="col">{t('charts.kp.starLord')}</th>
          <th scope="col">{t('charts.kp.subLord')}</th>
          {#if subSub}<th scope="col">{t('charts.kp.subSubLord')}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each rows as r (r.key)}
          <tr>
            <th scope="row">{r.head}</th>
            <td>{fixed4(r.p.longitude)}</td>
            <td>{rashi(r.p.rashi)}</td>
            <td>{fixed4(r.p.degree)}</td>
            <td>{nakshatra(r.p.nakshatra)}</td>
            <td>{lord(r.p.sign_lord)}</td>
            <td>{lord(r.p.star_lord)}</td>
            <td>{lord(r.p.sub_lord)}</td>
            {#if subSub}<td>{lord(r.p.sub_sub_lord)}</td>{/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </ScrollRegion>
{/snippet}

<div class="kp">
  {#if !print}
    <div class="controls">
      <Segmented
        size="sm"
        label={t('charts.pic.view')}
        options={[
          { value: 'table', label: t('charts.pic.viewTable') },
          { value: 'picture', label: t('charts.pic.viewPicture') },
        ]}
        bind:value={view}
        onchange={(v) => writeStored(VIEW_KEY, v)}
      />
      {#if view === 'picture'}
        <Segmented
          size="sm"
          label={t('charts.pic.detail')}
          options={CYCLE_DENSITIES.map((value) => ({ value, label: t(DETAIL_LABEL[value]) }))}
          bind:value={density}
          onchange={(v) => writeStored(DENSITY_KEY, v)}
        />
      {/if}
    </div>
  {/if}
  {#if view === 'picture'}
    <KpSublords {payload} {density} tableId="kp-{uid}-planets" />
  {/if}

  <!-- The table twin of the picture: the skip link leads here. -->
  <div data-section="planets" id="kp-{uid}-planets">
    <h4>{t('charts.kp.planets')}</h4>
    {@render points(t('charts.kp.planets'), t('charts.kp.body'), planets)}
  </div>

  <div data-section="cusps">
    <h4>{t('charts.kp.cusps')}</h4>
    {#if cusps.status === 'ok'}
      {#if cusps.fallback !== null}
        <p class="note">
          {t('charts.kp.fallback', { system: houseSystem(cusps.system), used: houseSystem(cusps.used) })}
        </p>
      {/if}
      {@render points(
        t('charts.kp.cusps'),
        t('charts.kp.cusp'),
        cuspRows,
        t('charts.kp.cuspsCaption', { system: houseSystem(cusps.used) }),
      )}
    {:else}
      <p class="note">{t('charts.kp.part', { reason: cusps.reason })}</p>
      {#if cusps.reason === 'location_required' && birthHref}
        <p class="note"><a href={birthHref}>{t('charts.fix.kp.place')}</a></p>
      {/if}
    {/if}
  </div>

  <p class="note">
    {t('charts.zw.pack')}: {pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {schoolLabel?.(pack.pack, pack.school) ?? pack.school};
    {t('charts.kp.ayanamsa')}: {ayanamsa};
    {t('charts.kp.node')}: {node};
    {t('charts.kp.subSubLevel')}: {t(subSub ? 'charts.kp.on' : 'charts.kp.off')};
    {t('charts.kp.houseSystem')}: {houseSystem(o.house_system)};
    {t('charts.kp.ephemeris')}: {library}
  </p>
</div>

<style>
  .kp {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3) var(--sp-5);
  }
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
