<script lang="ts">
  // Vedic (SPEC §12.13): names and numbers only, in the order of the payload: the nine grahas, the Ascendant, the houses, the dasha
  // (levels 1 and 2 open, level 3 collapsible, then the periods running at the read-as-of date), the panchang of the moment of birth and
  // the day at the birth place (sunrise, sunset, hora, choghadiya and the parts of the day). Every value stands in a cell of its own.
  // The names (rashi, nakshatra, tithi, yoga, karana, the lords, the parts of the day, the choghadiya slot) are the payload's `labels`
  // (the pack the chart was made with), so a stored chart reads without the pack; a dignity is its own plain name in every language.
  // Nothing here says what a placement, a dignity, a period or a slot means, and no name carries a label of its own (P2). A part that
  // is not shown says why in a plain sentence and is never replaced by a reading without the place. No glossary, no (i) button, no
  // picture and no print view: the tables are the record, and copy as text stays.
  import type { VedicLabels, VedicPayload, VedicPeriod } from '@seshatlas/core';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { chartT } from './language.js';

  let {
    payload,
    schoolLabel,
    birthHref,
  }: {
    payload: VedicPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
    /** Where the birth place is edited: offered once, where the Ascendant is missing for want of a place. */
    birthHref?: string | undefined;
  } = $props();
  const t = chartT();
  const uid = $props.id();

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

<div class="vd">
  <div data-section="grahas">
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
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
