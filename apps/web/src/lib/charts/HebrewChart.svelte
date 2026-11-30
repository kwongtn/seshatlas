<script lang="ts">
  // The Hebrew date (SPEC §12.10): one small table for each part of the payload (the date, the day of the Omer count and, when
  // a dating is chosen, one of the 72 names), in the order of the payload. Names and numbers only; nothing says what a date, a
  // count or a name means (P2). The names come from the payload's own `labels` (the pack the chart was made with), so a stored
  // chart reads without the pack. A part that was left out because the birth place may not leave says so in words and shows no
  // date: the date of the midnight rule is never put in its place. The tables are the record; the tab stays a table until the person
  // chooses "Picture and table" (remembered per viewer on this device): the picture of the year (MM.D, wave 2) then stands above them.
  import type { HebrewPayload } from '@seshatlas/core';
  import Segmented from '../components/Segmented.svelte';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { readStored, writeStored } from './figure.js';
  import HebrewYear from './HebrewYear.svelte';
  import { pickName } from './labels.js';
  import { chartLang, chartT } from './language.js';
  import { isPlaceWithheld } from './payload.js';
  import { pictureState } from './picture-state.svelte.js';

  let {
    payload,
    schoolLabel,
    approximate = false,
    print = false,
  }: {
    payload: HebrewPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
    /** The birth time is approximate: said only when a part of this chart reads the time. */
    approximate?: boolean;
    /** The print view: the picture is always drawn above the tables and the choices are not offered. */
    print?: boolean;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  // ---- the picture (MM.D): the tab stays a table until the person chooses "Picture and table"; the choices are remembered per viewer ----
  const VIEW_KEY = 'seshatlas.charts.hebrew.view';
  const DENSITY_KEY = 'seshatlas.charts.hebrew.density';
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
  // What this picture shows now, for "Save as a picture" (its one option is the detail).
  const picture = pictureState();
  $effect(() => {
    if (picture && !print) picture.hebrew = { density };
  });
  $effect(() => () => {
    if (picture) picture.hebrew = null;
  });

  type Name = HebrewPayload['labels']['months'][string] | undefined;
  /** A value with the Hebrew spelling beside it (shown isolated, in Hebrew, so it never reorders the line around it). */
  type Cell = { text: string; he?: string | undefined };
  const own = (o: Record<string, Name> | undefined, k: string): Name =>
    o && Object.hasOwn(o, k) ? o[k] : undefined;
  const shown = (n: Name): string | undefined =>
    typeof n === 'string' ? n : n ? pickName(n, lang()) : undefined;
  const hebrew = (n: Name): string | undefined =>
    typeof n === 'object' && n !== null && typeof n.he === 'string' ? n.he : undefined;
  /** The Hebrew spelling only when it adds something to what is shown. */
  const named = (n: Name, key: string): Cell => {
    const text = shown(n) ?? key;
    const he = hebrew(n);
    return he && he !== text ? { text, he } : { text };
  };

  type Row = readonly [label: string, value: Cell | string];
  const labels = $derived(payload.labels);
  const sections = $derived.by(() => {
    const out: { key: string; title: string; rows: Row[]; notes: string[] }[] = [];
    const withheld = t('charts.he.withheld');

    // The date.
    const d = payload.date;
    if (isPlaceWithheld(d))
      out.push({ key: 'date', title: t('charts.he.date'), rows: [], notes: [withheld] });
    else
      out.push({
        key: 'date',
        title: t('charts.he.date'),
        rows: [
          [t('charts.he.year'), String(d.year)],
          [t('charts.he.month'), named(own(labels?.months, d.month), d.month)],
          [t('charts.he.day'), String(d.day)],
          [t('charts.he.yearType'), t(d.leap ? 'charts.he.leap' : 'charts.he.common')],
          [
            t('charts.he.begins'),
            t(
              payload.options.day_begins === 'sunset'
                ? 'charts.he.atSunset'
                : 'charts.he.atMidnight',
            ),
          ],
        ],
        notes: [],
      });

    // The day of the Omer count.
    const o = payload.omer;
    if (isPlaceWithheld(o))
      out.push({ key: 'omer', title: t('charts.he.omer'), rows: [], notes: [withheld] });
    else if (o === null)
      out.push({
        key: 'omer',
        title: t('charts.he.omer'),
        rows: [],
        notes: [t('charts.he.omerOutside')],
      });
    else {
      const l = labels?.omer;
      out.push({
        key: 'omer',
        title: t('charts.he.omer'),
        rows: [
          [t('charts.he.omerDay'), t('charts.he.ofFortyNine', { n: o })],
          ...(l
            ? ([
                [
                  t('charts.he.pairing'),
                  {
                    text: `${shown(l.inner) ?? ''} she-be-${shown(l.outer) ?? ''}`,
                    he:
                      hebrew(l.inner) && hebrew(l.outer)
                        ? `${hebrew(l.inner)} שב${hebrew(l.outer)}`
                        : undefined,
                  },
                ],
              ] as Row[])
            : []),
        ],
        notes: [],
      });
    }

    // The name of the 72, when a dating is chosen.
    const a = payload.angel;
    if (a === null)
      out.push({
        key: 'angel',
        title: t('charts.he.angel'),
        rows: [],
        notes: [t('charts.he.angelNone')],
      });
    else if (a.index === null)
      out.push({
        key: 'angel',
        title: t('charts.he.angel'),
        rows: [],
        notes: [t('charts.he.angelTime')],
      });
    else {
      const l = labels?.angel;
      out.push({
        key: 'angel',
        title: t('charts.he.angel'),
        rows: [
          [t('charts.he.angelNumber'), t('charts.he.ofSeventyTwo', { n: a.index })],
          [
            t('charts.he.angelName'),
            l ? { text: l.latin, he: `${l.root}${l.suffix}` } : { text: a.key },
          ],
        ],
        notes: [t('charts.he.dating')],
      });
    }
    return out;
  });
  const pack = $derived(payload.pack);
  // The time of day is read only by the sunset rule and by a dated name: only then can an approximate time matter.
  const timeRead = $derived(
    payload.options.day_begins === 'sunset' || payload.options.angel_dating === 'quinaries',
  );
</script>

<div class="he">
  {#if approximate && timeRead}<p class="note warn">{t('charts.he.approx')}</p>{/if}
  {#if !print}
    <div class="view">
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
    </div>
  {/if}
  {#if view === 'picture'}
    <HebrewYear
      {payload}
      bind:density
      tableId="he-{uid}-date"
      {print}
      ondensity={(v) => writeStored(DENSITY_KEY, v)}
    />
  {/if}
  {#each sections as s (s.key)}
    <section aria-labelledby="he-{uid}-{s.key}" data-section={s.key}>
      <h4 id="he-{uid}-{s.key}">{s.title}</h4>
      {#if s.rows.length}
        <table class="calc">
          <caption class="visually-hidden">{s.title}</caption>
          <tbody>
            {#each s.rows as [label, value] (label)}
              <tr>
                <th scope="row">{label}</th>
                <td>
                  {#if typeof value === 'string'}{value}{:else}{value.text}{#if value.he}{' '}(<bdi lang="he" dir="rtl">{value.he}</bdi>){/if}{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#each s.notes as note (note)}<p class="note">{note}</p>{/each}
    </section>
  {/each}
  <p class="note">
    {t('charts.zw.pack')}: {pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {schoolLabel?.(pack.pack, pack.school) ?? pack.school}
  </p>
</div>

<style>
  .he {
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
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .view {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
  }
  .note.warn {
    margin: 0;
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    color: inherit;
  }
</style>
