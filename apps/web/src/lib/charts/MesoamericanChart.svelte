<script lang="ts">
  // The Mesoamerican calendars (SPEC §12.9): one small table for each block of the payload, from the Long Count to the Aztec
  // day, in the order of the payload, and last the Dreamspell count (R-3a4: a modern count, 1990, not the traditional one; a table of
  // position, kin, tone and seal with one value in each cell, or its typed state). A day is named and nothing says what it means (P2). The names come from the payload's own
  // `labels` (the pack the chart was made with), so a stored chart reads without the pack; a K'iche' name stands beside the
  // Maya one only when the option recorded in the payload is on. The tables are the record. The page stays a table until the person
  // chooses "Picture and table" (remembered per viewer on this device): the picture of the birth day (MM.D, wave 1) then stands above
  // them, and the tables are its twin. A Maya day sign may have a small glyph beside its name (the set in the settings; never beside
  // an Aztec day), with the set's credit line under the Tzolk'in table; the glyph is decoration, and no text says what it means.
  import type { MesoamericanLabel, MesoamericanPayload } from '@seshatlas/core';
  import Segmented from '../components/Segmented.svelte';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import DayGlyph from './DayGlyph.svelte';
  import { readStored, writeStored } from './figure.js';
  import { activeGlyphChoice, glyphListWanted, glyphSets } from './glyph-sets.svelte.js';
  import { pickName } from './labels.js';
  import { chartLang, chartT } from './language.js';
  import MesoamericanBirth from './MesoamericanBirth.svelte';
  import MesoamericanCycles from './MesoamericanCycles.svelte';
  import { pictureState } from './picture-state.svelte.js';

  let {
    payload,
    schoolLabel,
    print = false,
    layout: asked = 'birth',
  }: {
    payload: MesoamericanPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
    /** The print view: the picture is always drawn above the tables and the choices are not offered. */
    print?: boolean;
    /** The picture of the print view (the address's `layout` word); the page remembers its own choice. */
    layout?: Layout;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  // ---- the picture (MM.D): the tab stays a table until the person chooses "Picture and table"; the choices are remembered per viewer ----
  const VIEW_KEY = 'seshatlas.charts.mesoamerican.view';
  const DENSITY_KEY = 'seshatlas.charts.mesoamerican.density';
  const LAYOUT_KEY = 'seshatlas.charts.mesoamerican.layout';
  type View = 'table' | 'picture';
  const VIEWS = ['table', 'picture'] as const;
  type Layout = 'birth' | 'cycles';
  const LAYOUTS = ['birth', 'cycles'] as const;
  const stored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T =>
    allowed.find((a) => a === readStored(key)) ?? fallback;
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let view = $state<View>(print ? 'picture' : stored<View>(VIEW_KEY, VIEWS, 'table'));
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let density = $state<CycleDensity>(
    print ? 'labelled' : stored<CycleDensity>(DENSITY_KEY, CYCLE_DENSITIES, 'labelled'),
  );
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let layout = $state<Layout>(print ? asked : stored<Layout>(LAYOUT_KEY, LAYOUTS, 'birth'));
  // What this picture shows now, for "Save as a picture" and the print link (its one option is the detail; the layout is the kind of the file).
  const picture = pictureState();
  $effect(() => {
    if (picture && !print) picture.mesoamerican = { density, layout };
  });
  $effect(() => () => {
    if (picture) picture.mesoamerican = null;
  });

  const own = (
    o: Record<string, MesoamericanLabel> | undefined,
    k: string,
  ): MesoamericanLabel | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
  const text = (n: MesoamericanLabel['name'] | undefined): string | undefined =>
    typeof n === 'string' ? n : pickName(n, lang());
  const named = (l: MesoamericanLabel | undefined, key: string) => text(l?.name) ?? key;
  const labels = $derived(payload.labels);
  // A Maya sign, with its K'iche' name beside it only when the display option is on.
  const maya = (key: string) => {
    const l = own(labels?.maya, key);
    const k = payload.options.show_kiche ? text(l?.kiche) : undefined;
    return `${named(l, key)}${k ? ` (${t('charts.mm.kiche')}: ${k})` : ''}`;
  };
  const nahuatl = (key: string) => named(own(labels?.nahuatl, key), key);
  const month = (key: string) => named(own(labels?.haab, key), key);
  const day = (d: { number: number; sign: string }) => `${d.number} ${maya(d.sign)}`;
  const haabDay = (h: { day: number; month: string }) => `${h.day} ${month(h.month)}`;

  // The glyph set the settings choose (null: none, or not known yet) and the pack's glyph key of a Maya sign.
  const glyphs = $derived(activeGlyphChoice());
  const glyphOf = (sign: string) => own(labels?.maya, sign)?.glyph;
  // A person's own set must be in the server's list to be shown: read it (once per page) only when the setting names one.
  $effect(() => {
    if (glyphListWanted()) glyphSets.load().catch(() => {});
  });
  // A name or a licence may end its own sentence; the line adds the full stop.
  const bare = (s: string) => s.replace(/[.。]$/, '');
  const credit = $derived(
    glyphs
      ? glyphs.attribution
        ? t('charts.mm.glyphs', {
            name: bare(glyphs.name),
            licence: bare(glyphs.licence),
            attribution: glyphs.attribution,
          })
        : t('charts.mm.glyphsPlain', { name: bare(glyphs.name), licence: bare(glyphs.licence) })
      : null,
  );

  // A row is a label, a value and, for a Maya day sign, the glyph key of that sign.
  type Row = readonly [label: string, value: string, glyph?: string | undefined];
  interface Section {
    key: string;
    title: string;
    rows: readonly Row[];
    /** A table with a header row (the Dreamspell count); one value to a cell. */
    grid?: { head: readonly string[]; body: readonly (readonly string[])[] };
    notes: readonly string[];
  }

  // The Dreamspell count (R-3a4). A payload without the block (stored before it, or by a pack without the file) is the `not_in_pack` state.
  const dreamspell = $derived.by((): Section => {
    const key = 'dreamspell';
    const title = t('charts.mm.dreamspell');
    const d = payload.dreamspell;
    const dl = labels?.dreamspell;
    const conv = d?.conventions
      ? [
          t('charts.mm.ds.row', { row: d.conventions.row }),
          ...(d.conventions.draft ? [t('charts.mm.ds.draft')] : []),
        ]
      : [];
    if (!d || d.kin === null)
      return {
        key,
        title,
        rows: [],
        notes: [
          d?.reason === 'leap_day' ? t('charts.mm.ds.leapDay') : t('charts.mm.ds.notInPack'),
          ...conv,
        ],
      };
    const names = dl?.positions;
    const word = (k: 'destiny' | 'guide' | 'analog' | 'antipode' | 'occult', plain: string) =>
      (names && text(names[k])) || plain;
    const seal = (k: string) => named(own(dl?.seals, k), k);
    const tone = (n: number) => {
      const l = own(dl?.tones, String(n));
      return l ? `${n} (${named(l, String(n))})` : String(n);
    };
    const line = (w: string, c: { kin: number; seal: string; tone: number } | undefined) =>
      c ? [[w, String(c.kin), tone(c.tone), seal(c.seal)] as const] : [];
    const p = d.positions;
    return {
      key,
      title,
      rows: [],
      grid: {
        head: [
          t('charts.mm.ds.position'),
          t('charts.mm.ds.kin'),
          t('charts.mm.ds.tone'),
          t('charts.mm.ds.seal'),
        ],
        body: [
          ...line(word('destiny', t('charts.mm.ds.centre')), d),
          ...line(word('guide', t('charts.mm.ds.top')), p?.guide),
          ...line(word('analog', t('charts.mm.ds.right')), p?.analog),
          ...line(word('antipode', t('charts.mm.ds.left')), p?.antipode),
          ...line(word('occult', t('charts.mm.ds.bottom')), p?.occult),
        ],
      },
      notes: conv,
    };
  });

  const sections = $derived.by((): Section[] => {
    const lc = payload.long_count;
    const g = payload.thirteen_day_group;
    const az = payload.aztec;
    const by = payload.year_bearer;
    return [
      {
        key: 'long_count',
        title: t('charts.mm.longCount'),
        rows: [
          [t('charts.mm.longCount'), `${lc.baktun}.${lc.katun}.${lc.tun}.${lc.winal}.${lc.kin}`],
          [t('charts.mm.units'), 'baktun.katun.tun.winal.kin'],
          [t('charts.mm.correlation'), String(payload.options.correlation)],
        ],
        notes: [t('charts.mm.linear'), t('charts.mm.oneDay')],
      },
      {
        key: 'tzolkin',
        title: t('charts.mm.tzolkin'),
        rows: [
          [t('charts.mm.number'), String(payload.tzolkin.number)],
          [t('charts.mm.sign'), maya(payload.tzolkin.sign), glyphOf(payload.tzolkin.sign)],
        ],
        notes: credit && glyphOf(payload.tzolkin.sign) ? [credit] : [],
      },
      {
        key: 'haab',
        title: t('charts.mm.haab'),
        rows: [
          [t('charts.mm.day'), t('charts.mm.dayFromZero', { n: payload.haab.day })],
          [t('charts.mm.period'), month(payload.haab.month)],
        ],
        notes: [],
      },
      {
        key: 'calendar_round',
        title: t('charts.mm.calendarRound'),
        rows: [
          [
            t('charts.mm.tzolkin'),
            day(payload.calendar_round.tzolkin),
            glyphOf(payload.calendar_round.tzolkin.sign),
          ],
          [t('charts.mm.haab'), haabDay(payload.calendar_round.haab)],
        ],
        notes: [],
      },
      {
        key: 'thirteen_day_group',
        title: t('charts.mm.group'),
        rows: [
          [t('charts.mm.groupNo'), t('charts.mm.ofTwenty', { n: g.index })],
          [t('charts.mm.beginsOn'), `1 ${maya(g.first_sign)}`, glyphOf(g.first_sign)],
          [t('charts.mm.day'), t('charts.mm.ofThirteen', { n: g.day })],
        ],
        notes: [],
      },
      {
        key: 'lord_of_night',
        title: t('charts.mm.lord'),
        rows: [
          [
            t('charts.mm.designation'),
            named(own(labels?.lords, `g${payload.lord_of_night.g}`), `G${payload.lord_of_night.g}`),
          ],
        ],
        notes: [],
      },
      {
        key: 'year_bearer',
        title: t('charts.mm.bearer'),
        rows: [
          [t('charts.mm.day'), day(by), glyphOf(by.sign)],
          [t('charts.mm.haabPosition'), String(by.offset)],
        ],
        notes: [t('charts.mm.bearerNote', { offset: by.offset })],
      },
      {
        key: 'aztec',
        title: t('charts.mm.aztec'),
        rows: [
          [t('charts.mm.day'), `${az.number} ${nahuatl(az.sign)}`],
          [t('charts.mm.groupNo'), t('charts.mm.ofTwenty', { n: az.group.index })],
          [t('charts.mm.beginsOn'), `1 ${nahuatl(az.group.first_sign)}`],
          [t('charts.mm.alignment'), az.alignment],
        ],
        notes: [],
      },
      dreamspell,
    ];
  });
  const pack = $derived(payload.pack);
</script>

<div class="mm">
  {#if !print}
    <div class="view">
      <Segmented
        size="sm"
        label={t('charts.mm.pic.view')}
        options={[
          { value: 'table', label: t('charts.mm.pic.viewTable') },
          { value: 'picture', label: t('charts.mm.pic.viewPicture') },
        ]}
        bind:value={view}
        onchange={(v) => writeStored(VIEW_KEY, v)}
      />
    </div>
  {/if}
  {#if view === 'picture'}
    {#if !print}
      <div class="view">
        <Segmented
          size="sm"
          label={t('charts.mm.pic.layout')}
          options={LAYOUTS.map((value) => ({ value, label: t(`charts.mm.pic.layout.${value}`) }))}
          bind:value={layout}
          onchange={(v) => writeStored(LAYOUT_KEY, v)}
        />
      </div>
    {/if}
    <!-- Remounted for each picture: the pinned mark belongs to one picture. -->
    {#key layout}
      {#if layout === 'cycles'}
        <MesoamericanCycles
          {payload}
          bind:density
          {print}
          ondensity={(v) => writeStored(DENSITY_KEY, v)}
        />
      {:else}
        <MesoamericanBirth
          {payload}
          bind:density
          tableId="{uid}-twin"
          {print}
          ondensity={(v) => writeStored(DENSITY_KEY, v)}
        />
      {/if}
    {/key}
  {/if}
  <!-- The table twin of the picture: the skip link leads here. -->
  <div class="twin" id="{uid}-twin">
  {#each sections as s (s.key)}
    <section aria-labelledby="mm-{uid}-{s.key}" data-section={s.key}>
      <h4 id="mm-{uid}-{s.key}">{s.title}</h4>
      {#if s.grid}
        <table class="calc">
          <caption class="visually-hidden">{s.title}</caption>
          <thead>
            <tr>
              {#each s.grid.head as h (h)}<th scope="col">{h}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each s.grid.body as [word, ...cells], r (r)}
              <tr>
                <th scope="row">{word}</th>
                {#each cells as cell, i (i)}<td>{cell}</td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
      {:else if s.rows.length > 0}
        <table class="calc">
          <caption class="visually-hidden">{s.title}</caption>
          <tbody>
            {#each s.rows as [label, value, glyph] (label)}
              <tr>
                <th scope="row">{label}</th>
                <td>
                  {#if glyph && glyphs}
                    <span class="sign"><DayGlyph set={glyphs} {glyph} /><span>{value}</span></span>
                  {:else}{value}{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#each s.notes as note (note)}<p class="note">{note}</p>{/each}
    </section>
  {/each}
  </div>
  <p class="note">
    {t('charts.zw.pack')}: {pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {schoolLabel?.(pack.pack, pack.school) ?? pack.school}
  </p>
</div>

<style>
  .mm,
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  /* Two columns that wrap, so a phone shows every value without a sideways scroll. */
  table.calc th,
  table.calc td {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  /* Only the row labels keep a minimum: the Dreamspell grid has four header cells, and 4 x 7rem would not fit a 390 px phone. */
  table.calc th[scope='row'] {
    min-width: 7rem;
  }
  /* A glyph beside the sign's name; the name wraps beside it. */
  .sign {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
