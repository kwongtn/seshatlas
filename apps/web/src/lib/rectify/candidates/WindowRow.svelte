<script lang="ts">
  // One window of the Candidates list: its date and width, the local clock of each (clock rule, place) it fits with the offset used, the
  // conventions and genders that fit it, and the answers that held across it. Mechanics only (P2): nothing says what a time implies.
  // The three controls are select, adopt and "compare"; select and adopt are off while the list is older than the answers.
  import type { CaseSettings, QuestionPack, RuleRef, TimeWindow } from '@seshatlas/core';
  import Badge from '../../components/Badge.svelte';
  import Button from '../../components/Button.svelte';
  import Disclosure from '../../components/Disclosure.svelte';
  import { formatNumber, t } from '../../i18n/index.svelte.js';
  import RuleLines from '../soft/RuleLines.svelte';
  import {
    answerLabel,
    civilOf,
    durationParts,
    gendersOf,
    offsetText,
    schoolNames,
    spanText,
  } from './candidates.js';
  import type { RuleGroup } from './support.js';

  interface Props {
    w: TimeWindow;
    settings: CaseSettings;
    pack: QuestionPack | null;
    chain: readonly string[];
    selected: boolean;
    /** The list is older than the answers: choosing or adopting waits for a new search. */
    locked: boolean;
    comparing: boolean;
    /** Three windows are ticked already, so this one cannot be added. */
    compareFull: boolean;
    onselect: (w: TimeWindow) => void;
    onadopt: (w: TimeWindow) => void;
    oncompare: (w: TimeWindow, on: boolean) => void;
    /** The window is (one of) the highest by support: a text badge. */
    highest?: boolean;
    /** The dated events and the pack's rules for them; with a count on the window they become "Rules for this window". */
    groups?: readonly RuleGroup[];
    packName?: string;
    /** The soft result's table of rules tried: with it a line says which rule held; without it (an older result) a line says counted. */
    rules?: readonly RuleRef[] | undefined;
  }
  let {
    w,
    settings,
    pack,
    chain,
    selected,
    locked,
    comparing,
    compareFull,
    onselect,
    onadopt,
    oncompare,
    highest = false,
    groups = [],
    packName = '',
    rules,
  }: Props = $props();

  const uid = $props.id();
  const first = $derived(w.local[0]);
  const date = $derived((first ? first.from : new Date(w.start).toISOString()).slice(0, 10));
  const width = $derived(
    durationParts(w.end - w.start)
      .map((p) => t(`rectify.cand.dur.${p.unit}`, { n: formatNumber(p.n) }))
      .join(' '),
  );
  const schools = $derived(schoolNames(w, settings, pack, chain));
  const genders = $derived(gendersOf(w));

  function ruleText(id: string): string {
    const c = civilOf(settings, id);
    if (!c) return id;
    if (c.kind === 'manual_offset') {
      return t('rectify.cand.civil.offset', { utc: offsetText(c.minutes * 60) });
    }
    return t(c.kind === 'lmt' ? 'rectify.cand.civil.lmt' : 'rectify.cand.civil.tz');
  }
  const placeText = (id: string | null) =>
    id === null ? '' : (settings.places.find((p) => p.id === id)?.name ?? id);
</script>

<li class="win" class:selected data-window={w.id}>
  <div class="head">
    <h3 id="win-{uid}">{t('rectify.cand.row.head', { date, width })}</h3>
    {#if selected}<span class="tag">{t('rectify.cand.row.selected')}</span>{/if}
    {#if highest}<Badge tone="accent">{t('rectify.cand.support.badge')}</Badge>{/if}
  </div>

  <ul class="clocks" aria-label={t('rectify.cand.row.clocks')}>
    {#each w.local as l (`${l.civil}|${l.place}`)}
      {@const s = spanText(l.from, l.to)}
      <li>
        <span class="rule">{ruleText(l.civil)}{l.place ? `, ${placeText(l.place)}` : ''}</span>
        <span>{t('rectify.cand.clock', { from: s.from, to: s.to })}</span>
        <span class="meta">{offsetText(l.offset_s)}</span>
      </li>
    {/each}
  </ul>

  {#if schools.length > 0}
    <p class="meta">{t('rectify.cand.row.schools', { names: schools.join(', ') })}</p>
  {/if}
  {#if settings.gender === 'unknown' && genders.length > 0}
    <p class="meta">
      {t('rectify.cand.row.genders', {
        names: genders.map((g) => t(`rectify.cand.gender.${g}`)).join(', '),
      })}
    </p>
  {/if}

  {#if w.supported_by.length > 0}
    <Disclosure
      id="held-{uid}"
      label={t('rectify.cand.row.held', { n: w.supported_by.length })}
    >
      <ul class="held" aria-labelledby="held-{uid}">
        {#each w.supported_by as key (key)}
          <li>{answerLabel(pack, key, chain)}</li>
        {/each}
      </ul>
    </Disclosure>
  {/if}

  {#if w.support}
    <p class="support">
      {w.support.tried === 0
        ? t('rectify.cand.support.noneTried')
        : t('rectify.cand.support.held', { held: w.support.held, tried: w.support.tried })}
    </p>
    {#if groups.length > 0}<RuleLines {w} support={w.support} {groups} {packName} {rules} {pack} {chain} />{/if}
  {/if}

  <div class="actions">
    <Button
      size="sm"
      variant={selected ? 'primary' : 'secondary'}
      aria-pressed={selected}
      aria-describedby="win-{uid}"
      disabled={locked}
      onclick={() => onselect(w)}
    >
      {t('rectify.cand.row.select')}
    </Button>
    <Button
      size="sm"
      aria-describedby="win-{uid}"
      disabled={locked}
      onclick={() => onadopt(w)}
    >
      {t('rectify.cand.row.adopt')}
    </Button>
    <label class="check">
      <input
        type="checkbox"
        checked={comparing}
        disabled={!comparing && compareFull}
        aria-describedby="win-{uid}"
        onchange={(e) => oncompare(w, e.currentTarget.checked)}
      />
      <span>{t('rectify.cand.row.compare')}</span>
    </label>
  </div>
</li>

<style>
  .win {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    list-style: none;
    min-width: 0;
  }
  /* Selected is the border weight and the word, never the colour alone. */
  .selected {
    border: 2px solid var(--c-accent);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
  }
  h3,
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  h3 {
    font-size: var(--fs-md);
  }
  .tag {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--c-accent);
  }
  .clocks,
  .held {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .clocks li {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-3);
  }
  .rule {
    font-weight: var(--fw-medium);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .support {
    font-weight: var(--fw-medium);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-4);
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-block-size: var(--tap);
  }
</style>
