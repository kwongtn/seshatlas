<script lang="ts">
  // Vedic (SPEC §12.13): names and numbers only, in the order of the payload: the nine grahas, the Ascendant, the houses, the dasha
  // (levels 1 and 2 open, level 3 collapsible, then the periods running at the read-as-of date), the panchang of the moment of birth and
  // the day at the birth place (sunrise, sunset, hora, choghadiya and the parts of the day). Every value stands in a cell of its own.
  // The names (rashi, nakshatra, tithi, yoga, karana, the lords, the parts of the day, the choghadiya slot) are the payload's `labels`
  // (the pack the chart was made with), so a stored chart reads without the pack; a dignity is its own plain name in every language.
  // Nothing here says what a placement, a dignity, a period or a slot means, and no name carries a label of its own (P2). A part that
  // is not shown says why in a plain sentence and is never replaced by a reading without the place. The tables are the record; the page
  // stays a table until the person chooses "Picture and table" (MM.5f, MM.D): the North and South squares, the dasha bars, the nakshatra
  // ring and the Ashtakavarga points (each a figure with Beginner-mode (i) of its own, a Save button and a print view), with the tables as
  // their twin. Copy as text stays.
  // After the panchang come the blocks of the payload (SPEC §12.13, MM.5b and MM.5d), each there only while its option is on: the divisional
  // charts (the rashi of each graha and of the Ascendant in each division, every value in a cell of its own), the Ashtakavarga points and the
  // seven added (numbers), and the rule-held lines (a plain sentence for each placement that holds, with the pack and the source; a rule that
  // does not hold has no line and nothing is counted). No name of the tradition's patterns is stored or shown anywhere.
  import type { VedicLabels, VedicPayload, VedicPeriod, VedicRuleHeld } from '@seshatlas/core';
  import { vedicDivisionBoxes, vedicDivisionNumber } from '@seshatlas/core/chartviz';
  import { resolve } from '$app/paths';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { readStored, writeStored } from './figure.js';
  import { chartT } from './language.js';
  import { pictureState } from './picture-state.svelte.js';
  import VedicAshtakavarga from './VedicAshtakavarga.svelte';
  import VedicDasha from './VedicDasha.svelte';
  import VedicNakshatra from './VedicNakshatra.svelte';
  import VedicSquare from './VedicSquare.svelte';
  import {
    divisionLabel,
    heldDivisions,
    VEDIC_ASHTAKAVARGA_TABLES,
    VEDIC_DENSITIES,
    VEDIC_DIVISIONS,
    VEDIC_PICTURES,
    type VedicAshtakavargaTable,
    type VedicDensity,
    type VedicDivision,
    type VedicPicture,
    validAshtakavargaTable,
    validDivision,
  } from './vedic-figure.js';

  let {
    payload,
    schoolLabel,
    birthHref,
    print = false,
    layout: asked = 'north',
    division: askedDivision = 'd1',
    table: askedTable = 'sav',
  }: {
    payload: VedicPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
    /** Where the birth place is edited: offered once, where the Ascendant is missing for want of a place. */
    birthHref?: string | undefined;
    /** The print view: the picture is always drawn above the tables and the choices are not offered. */
    print?: boolean;
    /** The picture of the print view (the address's `layout` word: a square, the dasha bars or the nakshatra ring); the page remembers its own choice. */
    layout?: VedicPicture;
    /** The division of the squares in the print view (the address's `division` word); the page remembers its own choice. */
    division?: VedicDivision;
    /** The Ashtakavarga table of the print view (the address's `table` word); the page remembers its own choice. */
    table?: VedicAshtakavargaTable;
  } = $props();
  const t = chartT();
  const uid = $props.id();

  // ---- the picture (MM.5f): the tab stays a table until the person chooses "Picture and table"; the choices are remembered per viewer ----
  const VIEW_KEY = 'seshatlas.charts.vedic.view';
  const LAYOUT_KEY = 'seshatlas.charts.vedic.layout';
  const DENSITY_KEY = 'seshatlas.charts.vedic.density';
  const DIVISION_KEY = 'seshatlas.charts.vedic.division';
  const TABLE_KEY = 'seshatlas.charts.vedic.table';
  type View = 'table' | 'picture';
  const stored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T =>
    allowed.find((a) => a === readStored(key)) ?? fallback;
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let view = $state<View>(
    print ? 'picture' : stored<View>(VIEW_KEY, ['table', 'picture'], 'table'),
  );
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let layout = $state<VedicPicture>(print ? asked : stored(LAYOUT_KEY, VEDIC_PICTURES, 'north'));
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let density = $state<VedicDensity>(
    print ? 'labelled' : stored(DENSITY_KEY, VEDIC_DENSITIES, 'labelled'),
  );
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let division = $state<VedicDivision>(
    print ? askedDivision : stored(DIVISION_KEY, VEDIC_DIVISIONS, 'd1'),
  );
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let avTable = $state<VedicAshtakavargaTable>(
    print ? askedTable : validAshtakavargaTable(readStored(TABLE_KEY)),
  );
  const DETAIL_LABEL = {
    glyphs: 'charts.vd.detail.glyphs',
    labelled: 'charts.vd.detail.labelled',
    full: 'charts.vd.detail.full',
  } as const satisfies Record<VedicDensity, MessageKey>;
  const PICTURE_DETAIL = {
    glyphs: 'charts.pic.detail.glyphs',
    labelled: 'charts.pic.detail.labelled',
    full: 'charts.pic.detail.full',
  } as const satisfies Record<VedicDensity, MessageKey>;
  /** The two squares keep their own words for the detail; the dasha bars and the nakshatra ring say it as the other pictures do. */
  const square = $derived(layout === 'north' || layout === 'south' ? layout : null);
  // What this picture shows now, for "Save as a picture" and the print link (the layout is the kind of the file, not an option).
  const picture = pictureState();
  $effect(() => {
    if (picture && !print)
      picture.vedic = {
        density,
        layout,
        division: square ? shownDivision : 'd1',
        ...(layout === 'ashtakavarga' ? { table: avTable } : {}),
      };
  });
  $effect(() => () => {
    if (picture) picture.vedic = null;
  });

  const L = $derived<Partial<VedicLabels>>(payload.labels ?? {});
  const cap = (id: string) =>
    id
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  const own = (g: Record<string, string> | undefined, id: string) =>
    g && Object.hasOwn(g, id) ? g[id] : undefined;
  const named = (g: Record<string, string> | undefined, id: string) => own(g, id) ?? cap(id);
  /** A term of the catalog, or `fallback` when this version has no such key (an id read from stored data). */
  const word = (key: string, fallback: string) => {
    const text = t(key as MessageKey);
    return text === key ? fallback : text;
  };
  const graha = (id: string) => word(`charts.body.${id}`, cap(id));
  /** The lord of a period or a nakshatra: a graha by its name, any other (a yogini) by the pack's. */
  const lord = (id: string) => word(`charts.body.${id}`, named(L.lord, id));
  const rashi = (id: string) => named(L.rashi, id);
  const nakshatra = (id: string) => named(L.nakshatra, id);
  const fixed4 = (x: number) => x.toFixed(4);
  /** The rashi of a longitude: the twelve names are in the order of the zodiac. */
  const rashiAt = (lon: number) => {
    const keys = Object.keys(L.rashi ?? {});
    const key = keys[Math.min(11, Math.floor((((lon % 360) + 360) % 360) / 30))];
    return key === undefined ? '-' : (own(L.rashi, key) ?? '-');
  };
  const houseSystem = (id: string) => word(`charts.house.${id}`, id);

  type Row = readonly [label: string, value: string];
  type PRow = { key: string; level: number; lord: string; start: string; end: string };
  /** The periods of the levels `from` to `to`, parent first: each row is one table row. */
  const flat = (
    ps: readonly VedicPeriod[],
    from: number,
    to: number,
    level = 1,
    path = '',
  ): PRow[] =>
    ps.flatMap((p, i) => [
      ...(level >= from && level <= to
        ? [{ key: `${path}${i}`, level, lord: p.lord, start: p.start, end: p.end }]
        : []),
      ...(p.sub && level < to ? flat(p.sub, from, to, level + 1, `${path}${i}.`) : []),
    ]);

  const d = $derived(payload.dasha);
  const pc = $derived(payload.panchang);
  const top = $derived(flat(d.periods, 1, 2));
  // One group of level-3 rows for each period of the first level, built only while its `<details>` is open.
  const groups = $derived(
    d.periods
      .map((p, i) => ({ i, lord: p.lord, rows: flat([p], 3, 3) }))
      .filter((g) => g.rows.length > 0),
  );
  let openGroup = $state<Record<number, boolean>>({});

  const dasha = $derived<Row[]>([
    [t('charts.vd.system'), cap(d.system)],
    [
      t('charts.vd.yearLength'),
      t('charts.vd.yearLengthValue', { id: d.year_length.id, days: String(d.year_length.days) }),
    ],
    [t('charts.vd.birthLord'), lord(d.birth_lord)],
    [
      t('charts.vd.balance'),
      t('charts.vd.balanceValue', { years: String(d.balance.years), days: String(d.balance.days) }),
    ],
  ]);
  const level = (n: number) => (n > 3 ? `${n}, ${t('charts.vd.notCommon')}` : String(n));

  const lagna = $derived(payload.lagna);
  const lagnaRows = $derived<Row[]>(
    lagna.status === 'ok'
      ? [
          [t('charts.vd.longitude'), fixed4(lagna.longitude)],
          [t('charts.vd.rashi'), rashi(lagna.rashi)],
          [t('charts.vd.degree'), fixed4(lagna.degree)],
          [t('charts.vd.nakshatra'), nakshatra(lagna.nakshatra)],
          [t('charts.vd.pada'), String(lagna.pada)],
          [t('charts.vd.lord'), lord(lagna.nakshatra_lord)],
        ]
      : [],
  );

  const panchang = $derived.by<Row[]>(() => {
    const v = pc.vara;
    return [
      [t('charts.vd.tithi'), named(L.tithi, pc.tithi.name)],
      [t('charts.vd.tithiNumber'), String(pc.tithi.index)],
      [t('charts.vd.paksha'), cap(pc.tithi.paksha)],
      [t('charts.vd.nakshatra'), nakshatra(pc.nakshatra.name)],
      [t('charts.vd.pada'), String(pc.nakshatra.pada)],
      [t('charts.vd.yoga'), named(L.yoga, pc.yoga.name)],
      [t('charts.vd.yogaNumber'), String(pc.yoga.index)],
      [t('charts.vd.karana'), named(L.karana, pc.karana.name)],
      [t('charts.vd.karanaNumber'), String(pc.karana.index)],
      ...(v.status === 'ok'
        ? ([
            [t('charts.vd.weekday'), word(`charts.vd.${v.day}`, cap(v.day))],
            [t('charts.vd.vara'), named(L.vara, v.day)],
          ] as Row[])
        : ([[t('charts.vd.weekday'), t('charts.vd.part', { reason: v.reason })]] as Row[])),
    ];
  });
  const day = $derived(pc.day);
  const dayRows = $derived<Row[]>(
    day.status === 'ok'
      ? [
          [t('charts.vd.sunrise'), day.sunrise],
          [t('charts.vd.sunset'), day.sunset],
          [t('charts.vd.nextSunrise'), day.next_sunrise],
        ]
      : [],
  );
  const windows = $derived(
    day.status === 'ok'
      ? [
          {
            key: 'hora',
            name: t('charts.vd.hora', { n: String(day.hora.index), lord: lord(day.hora.lord) }),
            start: day.hora.start,
            end: day.hora.end,
          },
          {
            key: 'choghadiya',
            name: t('charts.vd.choghadiya', {
              period: t(
                day.choghadiya.period === 'day' ? 'charts.vd.periodDay' : 'charts.vd.periodNight',
              ),
              n: String(day.choghadiya.slot),
              name: named(L.choghadiya, day.choghadiya.name),
            }),
            start: day.choghadiya.start,
            end: day.choghadiya.end,
          },
          ...day.parts.map((r) => ({
            key: `part-${r.id}`,
            name: named(L.part, r.id),
            start: r.start,
            end: r.end,
          })),
        ]
      : [],
  );

  const pack = $derived(payload.pack);
  const o = $derived(payload.options);
  const ayanamsa = $derived(
    `${word(`charts.ayanamsa.${o.ayanamsa}`, o.ayanamsa)}, ${o.ayanamsa_degrees}`,
  );
  const node = $derived(word(`charts.set.node.${o.node}`, o.node));
  const dayBegins = $derived(word(`charts.set.vd.${o.day_begins}`, o.day_begins));
  const library = $derived(
    Object.entries(payload.library)
      .map(([k, v]) => `${k} ${v}`)
      .join(', '),
  );

  const vargas = $derived(payload.vargas);
  // The divisions of the squares (V-3): the select lists those the payload holds, d1 first, and is not there while the block is off. A choice
  // remembered on this device counts only while the select lists it (a set that changed, or the block switched off, leaves the birth chart);
  // an address asks for exactly the division it names, and one the payload does not hold is a sentence saying why, not the birth chart.
  const divisionsHeld = $derived(heldDivisions(payload));
  const divisionOptions = $derived(
    divisionsHeld.length === 0
      ? []
      : [
          divisionsHeld.find((h) => h.value === 'd1') ?? { value: 'd1' as const, name: undefined },
          ...divisionsHeld.filter((h) => h.value !== 'd1'),
        ].map((h) => ({ value: h.value, label: divisionLabel(h.value, h.name) })),
  );
  const shownDivision = $derived<VedicDivision>(
    print || divisionOptions.some((o) => o.value === division) ? division : 'd1',
  );
  // The division's rows beside its picture: what the table twin of a division lists (the Ascendant, then each graha's rashi).
  const divisionTwin = $derived.by(() => {
    if (!square || shownDivision === 'd1' || vargas?.status !== 'ok') return null;
    const row = vargas.rows.find((r) => r.varga === vedicDivisionNumber(shownDivision));
    if (!row || vedicDivisionBoxes(payload, shownDivision).status !== 'ok') return null;
    return {
      row,
      title: `${t('charts.vd.fig.division')} ${divisionLabel(shownDivision, L.vargas?.[String(row.varga)])}`,
    };
  });
  const av = $derived(payload.ashtakavarga);
  /** The nine tables the Ashtakavarga picture can draw: the seven grahas', the Ascendant's and the seven added, named as the tab's table names them. */
  const avOptions = $derived(
    VEDIC_ASHTAKAVARGA_TABLES.map((value) => ({
      value,
      label:
        value === 'lagna'
          ? t('charts.vd.ascendant')
          : value === 'sav'
            ? t('charts.vd.sevenAdded')
            : graha(value),
    })),
  );
  const held = $derived(payload.rule_held);
  const packName = $derived(pack.pack ?? t('charts.we.packBuiltIn'));
  /** The twelve rashi keys in the order of the zodiac, which is the order of the twelve counts. */
  const rashiIds = $derived(Object.keys(L.rashi ?? {}));
  const rashiOf = (i: number) => (rashiIds[i] === undefined ? String(i + 1) : rashi(rashiIds[i]));
  const divisionName = (n: number) => own(L.vargas, String(n)) ?? `D${n}`;
  /** One plain sentence for a block, or a column of it, that is not shown. */
  const blockWhy = (block: 'vargas' | 'ashtakavarga' | 'rule_held', reason: string) =>
    reason === 'not_in_pack'
      ? t(`charts.vd.notInPack.${block}`)
      : reason === 'ephemeris_not_loaded'
        ? t('charts.vd.notLoaded')
        : t('charts.vd.part', { reason });
  /** The one link that adds the place is the Ascendant's: a block offers it only when the Ascendant did not. */
  const placeLink = $derived(
    birthHref !== undefined && !(lagna.status !== 'ok' && lagna.reason === 'location_required'),
  );
  const reference = (id: string) => word(`charts.vd.ref.${id}`, cap(id));
  const heldLine = (h: Extract<VedicRuleHeld, { status: 'ok' }>['held'][number]) => {
    const common = { pack: packName, rule: h.rule, source: own(L.rule_held, h.rule) ?? '-' };
    return h.kind === 'all-in-arc'
      ? t('charts.vd.heldArc', { ...common, node: graha(h.arc) })
      : t(h.as_of === undefined ? 'charts.vd.heldHouse' : 'charts.vd.heldHouseAsOf', {
          ...common,
          graha: graha(h.subject),
          house: String(h.house),
          reference: reference(h.reference),
          at: h.as_of ?? '',
        });
  };
</script>

{#snippet kv(title: string, key: string, rows: readonly Row[])}
  <div data-section={key}>
    <h4 id="vd-{uid}-{key}">{title}</h4>
    <table class="calc kv">
      <caption class="visually-hidden">{title}</caption>
      <tbody>
        {#each rows as [label, value] (label)}
          <tr><th scope="row">{label}</th><td>{value}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

{#snippet periods(title: string, rows: readonly PRow[])}
  <ScrollRegion label={title} hint={t('charts.scroll')}>
    <table class="calc">
      <caption class="visually-hidden">{title}</caption>
      <thead>
        <tr>
          <th scope="col">{t('charts.vd.level')}</th>
          <th scope="col">{t('charts.vd.lord')}</th>
          <th scope="col">{t('charts.vd.begins')}</th>
          <th scope="col">{t('charts.vd.ends')}</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as r (r.key)}
          <tr><td>{level(r.level)}</td><td>{lord(r.lord)}</td><td>{r.start}</td><td>{r.end}</td></tr>
        {/each}
      </tbody>
    </table>
  </ScrollRegion>
{/snippet}

{#snippet whyNot(reason: string)}
  <p class="note">{t('charts.vd.part', { reason })}</p>
{/snippet}

{#snippet blockNote(block: 'vargas' | 'ashtakavarga' | 'rule_held', reason: string)}
  <p class="note">{blockWhy(block, reason)}</p>
  {#if reason === 'location_required' && placeLink}
    <p class="note"><a href={birthHref}>{t('charts.fix.vd.place')}</a></p>
  {/if}
{/snippet}

<div class="vd">
  {#if !print}
    <div class="view">
      <Segmented
        size="sm"
        label={t('charts.vd.view')}
        options={[
          { value: 'table', label: t('charts.vd.viewTable') },
          { value: 'picture', label: t('charts.vd.viewPicture') },
        ]}
        bind:value={view}
        onchange={(v) => writeStored(VIEW_KEY, v)}
      />
    </div>
  {/if}
  {#if view === 'picture'}
    {#if !print}
      <div class="controls">
        <Segmented
          size="sm"
          label={t('charts.vd.layout')}
          options={VEDIC_PICTURES.map((value) => ({ value, label: t(`charts.vd.layout.${value}`) }))}
          bind:value={layout}
          onchange={(v) => writeStored(LAYOUT_KEY, v)}
        />
        <Segmented
          size="sm"
          label={t('charts.vd.detail')}
          options={VEDIC_DENSITIES.map((value) => ({
            value,
            label: t((square ? DETAIL_LABEL : PICTURE_DETAIL)[value]),
          }))}
          bind:value={density}
          onchange={(v) => writeStored(DENSITY_KEY, v)}
        />
        {#if layout === 'ashtakavarga' && av?.status === 'ok'}
          <Select
            label={t('charts.vd.av.table')}
            options={avOptions}
            value={avTable}
            onchange={(e) => {
              avTable = validAshtakavargaTable(e.currentTarget.value);
              writeStored(TABLE_KEY, avTable);
            }}
          />
        {/if}
        {#if square && divisionOptions.length > 0}
          <Select
            label={t('charts.vd.fig.division')}
            options={divisionOptions}
            value={shownDivision}
            onchange={(e) => {
              division = validDivision(e.currentTarget.value);
              writeStored(DIVISION_KEY, division);
            }}
          />
        {/if}
      </div>
      {#if square && divisionOptions.length === 0}
        <!-- The block is off (or the pack has no table): the select is not there, and this says how to bring it back. -->
        <p class="note">
          {#if payload.vargas === undefined}
            {t('charts.vd.division.off')}
            <a href="{resolve('/settings')}#charts">{t('charts.fix.settings')}</a>
          {:else}
            {t('charts.vd.notInPack.vargas')}
          {/if}
        </p>
      {/if}
    {/if}
    <!-- Remounted for each picture: the pinned mark belongs to one picture. -->
    {#key layout}
      {#if square}
        <VedicSquare
          {payload}
          layout={square}
          {density}
          division={shownDivision}
          {graha}
          tableId="{uid}-twin"
          {birthHref}
        />
      {:else if layout === 'dasha'}
        <VedicDasha {payload} {density} tableId="vd-{uid}-dasha-facts" />
      {:else if layout === 'ashtakavarga'}
        <VedicAshtakavarga {payload} {density} table={avTable} tableId="vd-{uid}-ashtakavarga" {print} />
      {:else}
        <VedicNakshatra {payload} {density} {graha} />
      {/if}
    {/key}
  {/if}

  <!-- The table twin of the picture: the skip link leads here. A division has its own, above the birth chart's grahas. -->
  {#if divisionTwin && view === 'picture'}
    <div data-section="division" id="{uid}-twin">
      <h4 id="vd-{uid}-division">{divisionTwin.title}</h4>
      <ScrollRegion label={divisionTwin.title} hint={t('charts.scroll')}>
        <table class="calc">
          <caption class="visually-hidden">{divisionTwin.title}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.vd.graha')}</th>
              <th scope="col">{t('charts.vd.rashi')}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t('charts.vd.ascendant')}</th>
              <td>{divisionTwin.row.lagna === null ? '-' : rashi(divisionTwin.row.lagna)}</td>
            </tr>
            {#each payload.grahas as g (g.body)}
              <tr><th scope="row">{graha(g.body)}</th><td>{rashi(divisionTwin.row.grahas[g.body])}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    </div>
  {/if}
  <div data-section="grahas" id={divisionTwin && view === 'picture' ? undefined : `${uid}-twin`}>
    <h4 id="vd-{uid}-grahas">{t('charts.vd.grahas')}</h4>
    <ScrollRegion label={t('charts.vd.grahas')} hint={t('charts.scroll')}>
      <table class="calc">
        <caption class="visually-hidden">{t('charts.vd.grahas')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('charts.vd.graha')}</th>
            <th scope="col">{t('charts.vd.longitude')}</th>
            <th scope="col">{t('charts.vd.rashi')}</th>
            <th scope="col">{t('charts.vd.degree')}</th>
            <th scope="col">{t('charts.vd.nakshatra')}</th>
            <th scope="col">{t('charts.vd.pada')}</th>
            <th scope="col">{t('charts.vd.lord')}</th>
            <th scope="col">{t('charts.vd.retrograde')}</th>
            <th scope="col">{t('charts.vd.house')}</th>
            <th scope="col">{t('charts.vd.dignity')}</th>
          </tr>
        </thead>
        <tbody>
          {#each payload.grahas as g (g.body)}
            <tr>
              <th scope="row">{graha(g.body)}</th>
              <td>{fixed4(g.longitude)}</td>
              <td>{rashi(g.rashi)}</td>
              <td>{fixed4(g.degree)}</td>
              <td>{nakshatra(g.nakshatra)}</td>
              <td>{g.pada}</td>
              <td>{lord(g.nakshatra_lord)}</td>
              <td>{g.retrograde ? t('charts.vd.yes') : t('charts.vd.no')}</td>
              <td>{g.house ?? '-'}</td>
              <td>{g.dignity === null ? '-' : cap(g.dignity)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
  </div>

  {#if lagna.status === 'ok'}
    {@render kv(t('charts.vd.lagna'), 'lagna', lagnaRows)}
  {:else}
    <div data-section="lagna">
      <h4 id="vd-{uid}-lagna">{t('charts.vd.lagna')}</h4>
      {@render whyNot(lagna.reason)}
      {#if lagna.reason === 'location_required' && birthHref}
        <p class="note"><a href={birthHref}>{t('charts.fix.vd.place')}</a></p>
      {/if}
    </div>
  {/if}

  <div data-section="houses">
    <h4 id="vd-{uid}-houses">{t('charts.vd.houses')}</h4>
    {#if payload.houses.status === 'ok'}
      {@const h = payload.houses}
      <ScrollRegion label={t('charts.vd.houses')} hint={t('charts.scroll')}>
        <table class="calc">
          <caption>{t('charts.vd.housesCaption', { system: houseSystem(h.system) })}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.vd.house')}</th>
              <th scope="col">{t('charts.vd.longitude')}</th>
              <th scope="col">{t('charts.vd.rashi')}</th>
              <th scope="col">{t('charts.vd.degree')}</th>
            </tr>
          </thead>
          <tbody>
            {#each h.cusps as c, i (i)}
              <tr><th scope="row">{i + 1}</th><td>{fixed4(c)}</td><td>{rashiAt(c)}</td><td>{fixed4(c % 30)}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {:else}
      {@render whyNot(payload.houses.reason)}
    {/if}
  </div>

  <div data-section="dasha">
    {@render kv(t('charts.vd.dasha'), 'dasha-facts', dasha)}
    <p class="note">{t('charts.vd.firstNote')}</p>
    {@render periods(t('charts.vd.levelTwo'), top)}
    {#each groups as g (g.i)}
      <details ontoggle={(e) => (openGroup[g.i] = e.currentTarget.open)}>
        <summary>{t('charts.vd.levelThree', { lord: lord(g.lord) })}</summary>
        {#if openGroup[g.i]}{@render periods(t('charts.vd.levelThree', { lord: lord(g.lord) }), g.rows)}{/if}
      </details>
    {/each}
  </div>

  <div data-section="running">
    <h4 id="vd-{uid}-running">{t('charts.vd.running')}</h4>
    {#if d.running === null}
      <p class="note">{t('charts.vd.runningNone')}</p>
    {:else}
      <table class="calc kv">
        <caption class="visually-hidden">{t('charts.vd.asOf')}</caption>
        <tbody><tr><th scope="row">{t('charts.vd.asOf')}</th><td>{d.running.as_of}</td></tr></tbody>
      </table>
      {@render periods(
        t('charts.vd.running'),
        d.running.chain.map((c) => ({ key: String(c.level), level: c.level, lord: c.lord, start: c.start, end: c.end })),
      )}
    {/if}
  </div>

  {@render kv(t('charts.vd.panchang'), 'panchang', panchang)}

  <div data-section="day">
    <h4 id="vd-{uid}-day">{t('charts.vd.day')}</h4>
    {#if day.status === 'ok'}
      <table class="calc kv">
        <caption class="visually-hidden">{t('charts.vd.day')}</caption>
        <tbody>
          {#each dayRows as [label, value] (label)}
            <tr><th scope="row">{label}</th><td>{value}</td></tr>
          {/each}
        </tbody>
      </table>
      <ScrollRegion label={t('charts.vd.windows')} hint={t('charts.scroll')}>
        <table class="calc">
          <caption class="visually-hidden">{t('charts.vd.windows')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.vd.window')}</th>
              <th scope="col">{t('charts.vd.begins')}</th>
              <th scope="col">{t('charts.vd.ends')}</th>
            </tr>
          </thead>
          <tbody>
            {#each windows as w (w.key)}
              <tr><th scope="row">{w.name}</th><td>{w.start}</td><td>{w.end}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {:else}
      {@render whyNot(day.reason)}
    {/if}
  </div>

  {#if vargas}
    <div data-section="vargas">
      <h4 id="vd-{uid}-vargas">{t('charts.vd.vargas')}</h4>
      {#if vargas.status !== 'ok'}
        {@render blockNote('vargas', vargas.reason)}
      {:else}
        <p class="note">{t('charts.vd.vargasSet', { set: cap(vargas.set), rules: vargas.rules })}</p>
        <ScrollRegion label={t('charts.vd.vargas')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption class="visually-hidden">{t('charts.vd.vargasCaption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.vd.varga')}</th>
                <th scope="col">{t('charts.vd.division')}</th>
                <th scope="col">{t('charts.vd.ascendant')}</th>
                {#each payload.grahas as g (g.body)}
                  <th scope="col">{graha(g.body)}</th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each vargas.rows as r (r.varga)}
                <tr>
                  <th scope="row">D{r.varga}</th>
                  <td>{divisionName(r.varga)}</td>
                  <td>{r.lagna === null ? '-' : rashi(r.lagna)}</td>
                  {#each payload.grahas as g (g.body)}
                    <td>{rashi(r.grahas[g.body])}</td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
        {#if vargas.lagna.status !== 'ok'}
          <p class="note">{t('charts.vd.ascendant')}: {blockWhy('vargas', vargas.lagna.reason)}</p>
          {#if vargas.lagna.reason === 'location_required' && placeLink}
            <p class="note"><a href={birthHref}>{t('charts.fix.vd.place')}</a></p>
          {/if}
        {/if}
      {/if}
    </div>
  {/if}

  {#if av}
    <div data-section="ashtakavarga">
      <h4 id="vd-{uid}-ashtakavarga">{t('charts.vd.ashtakavarga')}</h4>
      {#if av.status !== 'ok'}
        {@render blockNote('ashtakavarga', av.reason)}
      {:else}
        <p class="note">{t('charts.vd.tableLine', { pack: packName, id: av.table })}</p>
        <ScrollRegion label={t('charts.vd.ashtakavarga')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption class="visually-hidden">{t('charts.vd.pointsCaption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.vd.rashi')}</th>
                {#each av.bav as b (b.target)}
                  <th scope="col">{graha(b.target)}</th>
                {/each}
                <th scope="col">{t('charts.vd.ascendant')}</th>
                <th scope="col">{t('charts.vd.sevenAdded')}</th>
              </tr>
            </thead>
            <tbody>
              {#each av.sav as total, i (i)}
                <tr>
                  <th scope="row">{rashiOf(i)}</th>
                  {#each av.bav as b (b.target)}
                    <td>{b.points[i]}</td>
                  {/each}
                  <td>{av.lagna.points[i]}</td>
                  <td>{total}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
      {/if}
    </div>
  {/if}

  {#if held}
    <div data-section="rule-held">
      <h4 id="vd-{uid}-rule-held">{t('charts.vd.ruleHeld')}</h4>
      {#if held.status !== 'ok'}
        {@render blockNote('rule_held', held.reason)}
      {:else}
        <p class="note">{t('charts.vd.setLine', { pack: packName, id: held.set })}</p>
        <p class="note">{t('charts.vd.searched', { rules: held.searched.join(', ') })}</p>
        {#if held.held.length > 0}
          <ul class="lines">
            {#each held.held as h, i (i)}
              <li>{heldLine(h)}</li>
            {/each}
          </ul>
        {/if}
        {#each held.not_searched as n, i (i)}
          <p class="note">
            {t('charts.vd.notSearched', {
              rule: n.rule,
              reference: reference(n.reference),
              why: blockWhy('rule_held', n.reason),
            })}
          </p>
          {#if n.reason === 'location_required' && placeLink}
            <p class="note"><a href={birthHref}>{t('charts.fix.vd.place')}</a></p>
          {/if}
        {/each}
      {/if}
    </div>
  {/if}

  <p class="note">
    {t('charts.zw.pack')}: {pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {schoolLabel?.(pack.pack, pack.school) ?? pack.school};
    {t('charts.vd.ayanamsa')}: {ayanamsa};
    {t('charts.vd.node')}: {node};
    {t('charts.vd.houseSystem')}: {houseSystem(o.house_system)};
    {t('charts.vd.dayBegins')}: {dayBegins};
    {t('charts.vd.ephemeris')}: {library}
  </p>
</div>

<style>
  .vd {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  /* The two-column tables wrap, so a phone shows every value without a sideways scroll; the wide tables scroll inside their own region. */
  table.kv th,
  table.kv td {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  table.kv th {
    min-width: 6rem;
  }
  details {
    margin-block-start: var(--sp-2);
  }
  summary {
    cursor: pointer;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    color: var(--c-accent);
    font-size: var(--fs-sm);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3) var(--sp-5);
  }
  .lines {
    margin: var(--sp-1) 0 0;
    padding-inline-start: var(--sp-4);
  }
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
