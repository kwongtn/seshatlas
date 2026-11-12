<script lang="ts">
  // One window's shifted-copy control (MRE SO6, shrunk in MRE.6 D): the same rules counted for copies of the window moved either side,
  // as a sentence and as a table. The window's own count, its place in the order and the hold-out check are on the Candidates list, so
  // this panel does not rank the windows a second time. Counts as the engine made them (SO5); no probability, no sum across windows.
  // The table is the text twin of the sentence above it, so nothing is carried by a colour or a picture.
  import Disclosure from '../../components/Disclosure.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { controlTally, type ScoredWindow, windowClock } from './soft.js';

  let { item: w }: { item: ScoredWindow } = $props();

  const uid = $props.id();
  const clock = $derived(windowClock(w));
  const s = $derived(w.support);
  const tally = $derived(controlTally(s));
  const copies = $derived([...s.control].sort((a, b) => a.shift_min - b.shift_min));
</script>

<li class="win" data-window={w.id}>
  <p class="range">
    <strong>{t('rectify.soft.windows.range', { from: clock.from, to: clock.to })}</strong>
    {#if clock.more > 0}<span class="meta">{t('rectify.soft.windows.more', { n: clock.more })}</span>{/if}
  </p>
  <p class="meta">
    {tally
      ? t('rectify.soft.control.summary', { asOften: tally.asOften, counted: tally.counted })
      : t('rectify.soft.control.none')}
  </p>
  {#if copies.length > 0}
    <Disclosure id="ctl-{uid}" label={t('rectify.soft.control.detail')}>
      <table aria-labelledby="ctl-{uid}">
        <thead>
          <tr>
            <th scope="col">{t('rectify.soft.control.shift')}</th>
            <th scope="col">{t('rectify.soft.control.held')}</th>
          </tr>
        </thead>
        <tbody>
          {#each copies as c (c.shift_min)}
            <tr>
              <th scope="row">
                {t(c.shift_min < 0 ? 'rectify.soft.control.earlier' : 'rectify.soft.control.later', {
                  n: Math.abs(c.shift_min),
                })}
              </th>
              <td>{t('rectify.soft.control.heldOf', { held: c.held, tried: c.tried })}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </Disclosure>
  {/if}
</li>

<style>
  .win {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper);
    list-style: none;
    min-width: 0;
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  table {
    border-collapse: collapse;
    inline-size: 100%;
    max-inline-size: 22rem;
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: var(--sp-1) var(--sp-2);
    border-block-end: 1px solid var(--c-line);
    text-align: start;
  }
  thead th {
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
  }
</style>
