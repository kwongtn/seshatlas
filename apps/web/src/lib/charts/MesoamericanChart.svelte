<script lang="ts">
  // The Mesoamerican calendars (SPEC §12.9): one small table for each block of the payload, from the Long Count to the Aztec
  // day, in the order of the payload. A day is named and nothing says what it means (P2). The names come from the payload's own
  // `labels` (the pack the chart was made with), so a stored chart reads without the pack; a K'iche' name stands beside the
  // Maya one only when the option recorded in the payload is on. The tables are the record: there is no chart picture. A Maya day
  // sign may have a small glyph beside its name (the set in the settings; never beside an Aztec day), with the set's credit line
  // under the Tzolk'in table; the glyph is decoration, and no text says what it means.
  import type { MesoamericanLabel, MesoamericanPayload } from '@seshatlas/core';
  import DayGlyph from './DayGlyph.svelte';
  import { activeGlyphChoice, glyphListWanted, glyphSets } from './glyph-sets.svelte.js';
  import { pickName } from './labels.js';
  import { chartLang, chartT } from './language.js';

  let {
    payload,
    schoolLabel,
  }: {
    payload: MesoamericanPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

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
    notes: readonly string[];
  }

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
    ];
  });
  const pack = $derived(payload.pack);
</script>

<div class="mm">
  {#each sections as s (s.key)}
    <section aria-labelledby="mm-{uid}-{s.key}" data-section={s.key}>
      <h4 id="mm-{uid}-{s.key}">{s.title}</h4>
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
      {#each s.notes as note (note)}<p class="note">{note}</p>{/each}
    </section>
  {/each}
  <p class="note">
    {t('charts.zw.pack')}: {pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {schoolLabel?.(pack.pack, pack.school) ?? pack.school}
  </p>
</div>

<style>
  .mm {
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
  table.calc th {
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
