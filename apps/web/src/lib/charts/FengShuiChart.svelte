<script lang="ts">
  // Feng Shui (SPEC §12.14): names and numbers only, in the order of the payload: the Kua number with the eight mansions by compass point
  // (names, no grouping and no gloss), the Flying Stars (the facing as measured, the period and the three plates of nine palaces, one
  // number to a cell) and, only when a year or a date is typed in Settings, the annual stars (the plate, the palace of star 5, the Tai
  // Sui and the Three Killings as names with their mountain and palace, and the month for a date). The names (mansion, trigram, group,
  // mountain, branch, killing, star) are the payload's `labels`, so a stored chart reads without the pack. Nothing here says what a
  // direction, a mansion, a star, a palace, a mountain, a period or a year means, and no name carries a label of its own (P2). A block
  // that is not shown says why in one plain sentence. The tables are the record. The page stays a table until the person chooses "Picture
  // and table" (remembered per viewer on this device): the compass of the Eight Mansions and the Flying Stars plate (MM.D, wave 1, in
  // their own component, with the ring of the 24 mountains of wave 3 after them) then stand above them, and the tables are their twin; copy
  // as text stays. The picture has its own file so that
  // this one stays a page of tables: the words test reads both.
  import type { FengShuiLabels, FengShuiName, FengShuiPayload } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import FengShuiPicture from './FengShuiPicture.svelte';
  import {
    FENG_SHUI_VIEW_ORIENTATIONS,
    type FengShuiOrientation,
    type FengShuiPlateChoice,
  } from './feng-shui-figure.js';
  import { readStored, writeStored } from './figure.js';
  import { chartLang, chartT } from './language.js';

  let {
    payload,
    schoolLabel,
    print = false,
    orientation: askedOrientation = 'south_up',
    plate: askedPlate = 'natal',
  }: {
    payload: FengShuiPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
    /** The print view: the pictures are always drawn above the tables and the choices are not offered. */
    print?: boolean;
    /** The print view's orientation and plate (the address's words); the page remembers its own choices. */
    orientation?: FengShuiOrientation;
    plate?: FengShuiPlateChoice;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  // ---- the pictures: remembered per viewer on this device ----
  const VIEW_KEY = 'seshatlas.charts.fengshui.view';
  const DENSITY_KEY = 'seshatlas.charts.fengshui.density';
  const ORIENTATION_KEY = 'seshatlas.charts.fengshui.orientation';
  const PLATE_KEY = 'seshatlas.charts.fengshui.plate';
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
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let orientation = $state<FengShuiOrientation>(
    print ? askedOrientation : stored(ORIENTATION_KEY, FENG_SHUI_VIEW_ORIENTATIONS, 'south_up'),
  );
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let plateChoice = $state<FengShuiPlateChoice>(
    print
      ? askedPlate
      : stored<FengShuiPlateChoice>(PLATE_KEY, ['natal', 'annual', 'monthly'], 'natal'),
  );

  // shortcut: the supported span is written here (core keeps it private), when core exports it use that.
  const SPAN = { from: '1582-10-15', to: '2400-12-31' };

  const L = $derived<Partial<FengShuiLabels>>(payload.labels ?? {});
  function own<T>(g: Record<string, T> | undefined, id: string): T | undefined {
    return g && Object.hasOwn(g, id) ? g[id] : undefined;
  }
  /** A term of the catalog, or `fallback` when this version has no such key (an id read from stored data). */
  const word = (key: string, fallback: string) => {
    const text = t(key as MessageKey);
    return text === key ? fallback : text;
  };
  /** A pack name in the chart language; English adds the Chinese in brackets (as the copied text does). A name the payload lacks shows as its key. */
  const nameIn = (g: Record<string, FengShuiName> | undefined, id: string) => {
    const n = own(g, id);
    if (!n) return id;
    const zh = lang() === 'zh-TW' ? (n['zh-TW'] ?? n['zh-CN']) : (n['zh-CN'] ?? n['zh-TW']);
    if (lang() !== 'en') return zh ?? n.en;
    const cn = n['zh-CN'] ?? n['zh-TW'];
    return cn ? `${n.en} (${cn})` : n.en;
  };
  const compass = (c: string) => word(`charts.fs.compass.${c}`, c);
  const palace = (id: string) => compass(own(L.palace, id) ?? id);
  const mountain = (id: string) => nameIn(L.mountain, id);
  const branch = (id: string) => nameIn(L.branch, id);
  const star = (n: number) => nameIn(L.star, String(n));
  const flight = (d: string) => word(`charts.fs.${d}`, d);
  const boundary = (b: string) => word(`charts.fs.at.${b}`, b);

  type Row = readonly [label: string, value: string];
  const kua = $derived(payload.kua);
  const flying = $derived(payload.flying_stars);
  const annual = $derived(payload.annual);

  const kuaRows = $derived<Row[]>(
    kua.status === 'ok'
      ? [
          [t('charts.fs.year'), String(kua.year)],
          [t('charts.fs.yearFrom'), boundary(kua.year_boundary)],
          [t('charts.fs.raw'), String(kua.raw)],
          [t('charts.fs.number'), String(kua.number)],
          [t('charts.fs.trigram'), nameIn(L.trigram, kua.trigram)],
          [t('charts.fs.group'), nameIn(L.group, kua.group)],
        ]
      : [],
  );
  const flyingRows = $derived<Row[]>(
    flying.status === 'ok'
      ? [
          [t('charts.fs.facing'), flying.facing.degrees.toFixed(1)],
          [t('charts.fs.facingMountain'), mountain(flying.facing.mountain)],
          [t('charts.fs.facingPalace'), palace(flying.facing.palace)],
          [t('charts.fs.sitMountain'), mountain(flying.sitting.mountain)],
          [t('charts.fs.sitPalace'), palace(flying.sitting.palace)],
          [t('charts.fs.period'), String(flying.period.number)],
          [
            t('charts.fs.periodFrom'),
            flying.period.source === 'typed' ? t('charts.fs.typed') : t('charts.fs.fromDate'),
          ],
          [t('charts.fs.mountainCentre'), star(flying.mountain_plate.centre)],
          [t('charts.fs.mountainFlight'), flight(flying.mountain_plate.direction)],
          [t('charts.fs.waterCentre'), star(flying.water_plate.centre)],
          [t('charts.fs.waterFlight'), flight(flying.water_plate.direction)],
        ]
      : [],
  );
  const annualRows = $derived<Row[]>(
    annual.status === 'ok'
      ? [
          [t('charts.fs.target'), annual.target],
          [t('charts.fs.annualYear'), String(annual.year)],
          [t('charts.fs.centreStar'), star(annual.centre_star)],
          [t('charts.fs.star5'), palace(annual.star_5_palace)],
        ]
      : [],
  );
  /** Tai Sui first, then the Three Killings in the pack's order: each a name with its branch, mountain and palace. */
  const positions = $derived(
    annual.status === 'ok'
      ? [
          {
            key: 'tai-sui',
            name: t('charts.fs.taiSui'),
            branch: branch(annual.tai_sui.branch),
            mountain: mountain(annual.tai_sui.mountain),
            palace: palace(annual.tai_sui.palace),
          },
          ...annual.three_killings.map((k) => ({
            key: k.id,
            name: nameIn(L.killing, k.id),
            branch: branch(k.branch),
            mountain: mountain(k.mountain),
            palace: palace(k.palace),
          })),
        ]
      : [],
  );
  const monthRows = $derived<Row[]>(
    annual.status === 'ok' && annual.month
      ? [
          [t('charts.fs.monthIndex'), String(annual.month.index)],
          [t('charts.fs.branch'), branch(annual.month.branch)],
          [t('charts.fs.centreStar'), star(annual.month.centre_star)],
        ]
      : [],
  );

  const pack = $derived(payload.pack);
  const library = $derived(
    Object.entries(payload.library)
      .map(([k, v]) => `${k} ${v}`)
      .join(', '),
  );
  const settingsHref = `${resolve('/settings')}#charts`;
</script>

{#snippet kv(title: string, key: string, rows: readonly Row[])}
  <table class="calc kv" data-table={key}>
    <caption class="visually-hidden">{title}</caption>
    <tbody>
      {#each rows as [label, value] (label)}
        <tr><th scope="row">{label}</th><td>{value}</td></tr>
      {/each}
    </tbody>
  </table>
{/snippet}

{#snippet whyNot(reason: string)}
  <p class="note">{t('charts.fs.part', { reason, from: SPAN.from, to: SPAN.to })}</p>
  {#if reason === 'target_required'}<p class="note"><a href={settingsHref}>{t('charts.fix.settings')}</a></p>{/if}
{/snippet}

<!-- One number to a cell: a row of digits with spaces would be read as a telephone number by the redactor. -->
{#snippet plate(title: string, key: string, rows: readonly { palace: string; star: number }[])}
  <ScrollRegion label={title} hint={t('charts.scroll')}>
    <table class="calc" data-table={key}>
      <caption class="visually-hidden">{title}</caption>
      <thead>
        <tr>
          <th scope="col">{t('charts.fs.palace')}</th>
          <th scope="col">{t('charts.fs.star')}</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as r (r.palace)}
          <tr><th scope="row">{palace(r.palace)}</th><td>{r.star}</td></tr>
        {/each}
      </tbody>
    </table>
  </ScrollRegion>
{/snippet}

<div class="fs">
  {#if payload.approximate_time}<p class="note">{t('charts.fs.approx')}</p>{/if}

  {#if !print}
    <div class="view">
      <Segmented
        size="sm"
        label={t('charts.fs.pic.view')}
        options={[
          { value: 'table', label: t('charts.fs.pic.viewTable') },
          { value: 'picture', label: t('charts.fs.pic.viewPicture') },
        ]}
        bind:value={view}
        onchange={(v) => writeStored(VIEW_KEY, v)}
      />
    </div>
  {/if}
  {#if view === 'picture'}
    <FengShuiPicture
      {payload}
      bind:density
      bind:orientation
      bind:plate={plateChoice}
      tableIds={{ kua: `fs-${uid}-kua`, flying: `fs-${uid}-flying`, annual: `fs-${uid}-annual` }}
      {settingsHref}
      {print}
      ondensity={(v) => writeStored(DENSITY_KEY, v)}
      onorientation={(v) => writeStored(ORIENTATION_KEY, v)}
      onplate={(v) => writeStored(PLATE_KEY, v)}
    />
  {/if}

  <section aria-labelledby="fs-{uid}-kua" data-section="kua">
    <h4 id="fs-{uid}-kua">{t('charts.fs.kua')}</h4>
    {#if kua.status === 'ok'}
      {@render kv(t('charts.fs.kua'), 'kua', kuaRows)}
      <h5>{t('charts.fs.mansions')}</h5>
      <ScrollRegion label={t('charts.fs.mansions')} hint={t('charts.scroll')}>
        <table class="calc" data-table="mansions">
          <caption class="visually-hidden">{t('charts.fs.mansions')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.fs.direction')}</th>
              <th scope="col">{t('charts.fs.mansion')}</th>
            </tr>
          </thead>
          <tbody>
            {#each kua.mansions as m (m.direction)}
              <tr><th scope="row">{compass(m.direction)}</th><td>{nameIn(L.mansion, m.id)}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {:else}
      {@render whyNot(kua.reason)}
    {/if}
  </section>

  <section aria-labelledby="fs-{uid}-flying" data-section="flying">
    <h4 id="fs-{uid}-flying">{t('charts.fs.flying')}</h4>
    {#if flying.status === 'ok'}
      {@render kv(t('charts.fs.flying'), 'flying', flyingRows)}
      <p class="note">{t('charts.fs.compassFixed')}</p>
      <p class="note">{t('charts.fs.original')}</p>
      <h5>{t('charts.fs.palaces')}</h5>
      <p class="note">{t('charts.fs.palaceOrder')}</p>
      <ScrollRegion label={t('charts.fs.palaces')} hint={t('charts.scroll')}>
        <table class="calc" data-table="palaces">
          <caption class="visually-hidden">{t('charts.fs.palaces')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.fs.palace')}</th>
              <th scope="col">{t('charts.fs.base')}</th>
              <th scope="col">{t('charts.fs.mountain')}</th>
              <th scope="col">{t('charts.fs.water')}</th>
            </tr>
          </thead>
          <tbody>
            {#each flying.palaces as r (r.palace)}
              <tr>
                <th scope="row">{palace(r.palace)}</th>
                <td>{r.base}</td>
                <td>{r.mountain}</td>
                <td>{r.water}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {:else}
      {@render whyNot(flying.reason)}
    {/if}
  </section>

  <section aria-labelledby="fs-{uid}-annual" data-section="annual">
    <h4 id="fs-{uid}-annual">{t('charts.fs.annual')}</h4>
    {#if annual.status === 'ok'}
      {@render kv(t('charts.fs.annual'), 'annual', annualRows)}
      <p class="note">{t('charts.fs.turn')}</p>
      {@render plate(t('charts.fs.annualPlate'), 'annual-plate', annual.palaces)}
      <h5>{t('charts.fs.positions')}</h5>
      <ScrollRegion label={t('charts.fs.positions')} hint={t('charts.scroll')}>
        <table class="calc" data-table="positions">
          <caption class="visually-hidden">{t('charts.fs.positions')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.fs.name')}</th>
              <th scope="col">{t('charts.fs.branch')}</th>
              <th scope="col">{t('charts.fs.mountain')}</th>
              <th scope="col">{t('charts.fs.palace')}</th>
            </tr>
          </thead>
          <tbody>
            {#each positions as p (p.key)}
              <tr><th scope="row">{p.name}</th><td>{p.branch}</td><td>{p.mountain}</td><td>{p.palace}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
      {#if annual.month}
        <h5>{t('charts.fs.month')}</h5>
        {@render kv(t('charts.fs.month'), 'month', monthRows)}
        {@render plate(t('charts.fs.monthPlate'), 'month-plate', annual.month.palaces)}
      {/if}
    {:else}
      {@render whyNot(annual.reason)}
    {/if}
  </section>

  <p class="note">
    {t('charts.zw.pack')}: {pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {schoolLabel?.(pack.pack, pack.school) ?? pack.school};
    {t('charts.fs.yearFrom')}: {boundary(payload.options.year_boundary)};
    {t('charts.fs.library')}: {library}
  </p>
</div>

<style>
  .fs {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  h5 {
    margin: var(--sp-3) 0 var(--sp-1);
    font-size: var(--fs-sm);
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
  td {
    font-variant-numeric: tabular-nums;
  }
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
