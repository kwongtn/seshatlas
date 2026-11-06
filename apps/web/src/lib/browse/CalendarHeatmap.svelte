<script lang="ts">
  // A year of days as a grid (weeks are columns, Monday on top). One day is in the tab order at a
  // time; arrow keys move by day (up/down) and week (left/right), Home/End jump to the first and last
  // day, Enter chooses. Each day is named in full ("3 readings, 12 Oct 2026"); colour only supports it.
  import { tick } from 'svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { heatLevel, shiftDate, weekday } from './calendar.js';

  interface Props {
    days: readonly { date: string; count: number }[];
    /** First and last day shown, inclusive (`YYYY-MM-DD`). */
    from: string;
    to: string;
    selected?: string | null;
    label: string;
    onchoose: (date: string) => void;
  }
  let { days, from, to, selected = null, label, onchoose }: Props = $props();

  const uid = $props.id();
  let grid = $state<HTMLTableElement>();
  let scroller = $state<HTMLDivElement>();
  let focused = $state<string | null>(null);

  const counts = $derived(new Map(days.map((d) => [d.date, d.count])));
  const columns = $derived.by(() => {
    const cols: (string | null)[][] = [];
    let col: (string | null)[] = Array.from({ length: weekday(from) }, () => null);
    for (let d = from; d <= to; d = shiftDate(d, 1)) {
      col.push(d);
      if (col.length === 7) {
        cols.push(col);
        col = [];
      }
    }
    if (col.length) cols.push([...col, ...Array.from({ length: 7 - col.length }, () => null)]);
    return cols;
  });
  // A month is named over the week holding its 1st (the first week: when room is left before the next).
  const months = $derived(
    columns.map((col, i) => {
      const dates = col.filter((d) => d !== null);
      const start = dates.find((d) => (i === 0 ? Number(d.slice(8)) <= 21 : d.endsWith('-01')));
      return start ? short(start) : '';
    }),
  );
  const active = $derived(
    focused && focused >= from && focused <= to
      ? focused
      : selected && selected >= from && selected <= to
        ? selected
        : to,
  );
  // Monday, Wednesday and Friday are named (2026-01-05 is a Monday).
  const weekdays = $derived(
    [0, 1, 2, 3, 4, 5, 6].map((i) =>
      i % 2 || i === 6
        ? ''
        : formatWhen(`${shiftDate('2026-01-05', i)}T12:00:00Z`, 'UTC', { weekday: 'short' }),
    ),
  );

  function short(date: string) {
    return formatWhen(`${date}T12:00:00Z`, 'UTC', { month: 'short' });
  }
  function long(date: string) {
    return formatWhen(`${date}T12:00:00Z`, 'UTC', { dateStyle: 'medium' });
  }

  $effect(() => {
    // Start at the most recent weeks on narrow screens.
    if (scroller) scroller.scrollLeft = scroller.scrollWidth;
  });

  async function onkeydown(e: KeyboardEvent, date: string) {
    const step = (
      { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } as Record<string, number>
    )[e.key];
    let next =
      step !== undefined
        ? shiftDate(date, step)
        : e.key === 'Home'
          ? from
          : e.key === 'End'
            ? to
            : null;
    if (!next) return;
    e.preventDefault();
    if (next < from) next = from;
    if (next > to) next = to;
    focused = next;
    await tick();
    grid?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus();
  }
</script>

<div class="heatmap">
  <div class="frame">
    <div class="weekdays" aria-hidden="true">
      {#each weekdays as w, i (i)}<span>{w}</span>{/each}
    </div>
    <div class="scroller" bind:this={scroller}>
      <div class="months" aria-hidden="true" style:--cols={columns.length}>
        {#each months as m, i (i)}<span>{m}</span>{/each}
      </div>
      <table bind:this={grid} role="grid" aria-label={label} aria-describedby="hm-{uid}-hint">
        <tbody>
          {#each { length: 7 }, row (row)}
            <tr>
              {#each columns as col, c (c)}
                {@const date = col[row]}
                <td>
                  {#if date}
                    {@const count = counts.get(date) ?? 0}
                    <button
                      type="button"
                      class="day l{heatLevel(count)}"
                      data-date={date}
                      tabindex={date === active ? 0 : -1}
                      aria-pressed={date === selected}
                      aria-label={t('browse.heatmap.day', { count, date: long(date) })}
                      onclick={() => {
                        focused = date;
                        onchoose(date);
                      }}
                      onkeydown={(e) => onkeydown(e, date)}
                    ></button>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
  <div class="foot">
    <p class="meta" id="hm-{uid}-hint">{t('browse.heatmap.hint')}</p>
    <p class="legend meta" aria-hidden="true">
      <span>{t('browse.heatmap.fewer')}</span>
      {#each [0, 1, 2, 3, 4] as l (l)}<span class="sw l{l}"></span>{/each}
      <span>{t('browse.heatmap.more')}</span>
    </p>
  </div>
</div>

<style>
  .heatmap {
    --cell: 20px;
    --gap: 4px;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .frame {
    display: flex;
    gap: var(--sp-2);
  }
  .weekdays {
    display: grid;
    grid-template-rows: repeat(7, var(--cell));
    row-gap: var(--gap);
    padding-top: calc(1.4em + var(--gap));
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
    line-height: var(--cell);
  }
  .scroller {
    overflow-x: auto;
    padding-bottom: var(--sp-1);
    scrollbar-width: thin;
  }
  .months {
    display: grid;
    grid-template-columns: repeat(var(--cols), calc(var(--cell) + var(--gap)));
    height: 1.4em;
    padding-inline-start: var(--gap);
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
    white-space: nowrap;
  }
  table {
    border-collapse: separate;
    border-spacing: var(--gap);
  }
  td {
    width: var(--cell);
    height: var(--cell);
    padding: 0;
  }
  .day,
  .sw {
    display: block;
    width: var(--cell);
    height: var(--cell);
    border-radius: 4px;
  }
  .day {
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
    cursor: pointer;
  }
  .day:hover {
    border-color: var(--c-ink-muted);
  }
  .day[aria-pressed='true'] {
    outline: 2px solid var(--c-ink);
    outline-offset: 1px;
  }
  .l0 {
    background: var(--c-paper-sunken);
  }
  .l1 {
    background: color-mix(in srgb, var(--c-accent) 30%, var(--c-paper-raised));
  }
  .l2 {
    background: color-mix(in srgb, var(--c-accent) 52%, var(--c-paper-raised));
  }
  .l3 {
    background: color-mix(in srgb, var(--c-accent) 76%, var(--c-paper-raised));
  }
  .l4 {
    background: var(--c-accent-strong);
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-4);
  }
  .legend {
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }
  .legend .sw {
    --cell: 12px;
    border-radius: 2px;
  }
  .legend span:first-child {
    margin-inline-end: var(--sp-1);
  }
  .legend span:last-child {
    margin-inline-start: var(--sp-1);
  }
</style>
