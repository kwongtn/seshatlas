<script lang="ts">
  // The date range of a case (plan 8, "Set-up"): solar dates, or 农历 dates that the server converts. What is saved is always the two
  // solar days plus how they were entered. A range is saved only when both ends are real days inside 1900-2030 and in order, so a
  // range outside the span cannot be typed into the case. Over 20 years a note appears, over 60 a stronger one; neither refuses.
  import type { DateRangeSetting } from '@seshatlas/core';
  import { onMount, untrack } from 'svelte';
  import { call } from '../../api/client.svelte.js';
  import Button from '../../components/Button.svelte';
  import Segmented from '../../components/Segmented.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { instantOf, lunarOfPreview } from '../../entities/entity.js';
  import { t } from '../../i18n/index.svelte.js';
  import { formatDate } from '../../llm/labels.js';
  import LunarDate from './LunarDate.svelte';
  import {
    blankLunar,
    checkDay,
    defaultEnd,
    LUNAR_TZ,
    LUNAR_YEARS,
    type LunarDraft,
    type Resolved,
    rangeDays,
    rangeLevel,
    rangeYears,
    SPAN,
    sameRange,
  } from './setup.js';

  interface Props {
    /** The saved range (the case's settings, unsent edits included). */
    range: DateRangeSetting | null;
    onchange: (range: DateRangeSetting | null) => void;
  }
  let { range, onchange }: Props = $props();

  type Mode = 'solar' | 'lunar';
  // The fields start from the saved range and are the person's drafts from then on.
  let mode = $state<Mode>(untrack(() => range?.entered_as ?? 'solar'));
  let fromText = $state(untrack(() => range?.from ?? ''));
  let toText = $state(untrack(() => range?.to ?? ''));
  let lunarFrom = $state<LunarDraft>(blankLunar());
  let lunarTo = $state<LunarDraft>(blankLunar());
  let doneFrom = $state.raw<Resolved>({ state: 'idle' });
  let doneTo = $state.raw<Resolved>({ state: 'idle' });
  let lastFrom = untrack(() => fromText);

  const span = { from: SPAN.from, to: SPAN.to };
  const outside = () => t('rectify.setup.range.outside', span);

  /** Saves the range when it is whole and in order; does nothing when it is already the saved one. */
  function commit(from: string, to: string, enteredAs: Mode) {
    if (checkDay(from) !== 'ok' || checkDay(to) !== 'ok' || to < from) return;
    const next: DateRangeSetting = { from, to, entered_as: enteredAs };
    if (!sameRange(next, range)) onchange(next);
  }

  // Solar entry. An empty pair clears the range; a start typed while the end is empty proposes the default length.
  $effect(() => {
    if (mode !== 'solar') return;
    const f = fromText;
    const to = toText;
    untrack(() => {
      const started = checkDay(lastFrom) !== 'ok' && checkDay(f) === 'ok';
      lastFrom = f;
      if (started && to === '') {
        toText = defaultEnd(f);
        return;
      }
      if (f === '' && to === '') {
        if (range) onchange(null);
        return;
      }
      commit(f, to, 'solar');
    });
  });

  // 农历 entry: both ends converted by the server.
  $effect(() => {
    if (mode !== 'lunar' || doneFrom.state !== 'ok' || doneTo.state !== 'ok') return;
    const { date: from } = doneFrom;
    const { date: to } = doneTo;
    untrack(() => commit(from, to, 'lunar'));
  });

  let fillToken = 0;
  /** Puts the 农历 days of a saved range into the 农历 fields (a year the lookup cannot answer stays empty). */
  async function fillLunar(r: DateRangeSetting | null) {
    const token = ++fillToken;
    if (!r) {
      lunarFrom = blankLunar();
      lunarTo = blankLunar();
      return;
    }
    const one = async (day: string): Promise<LunarDraft> => {
      try {
        const facts = lunarOfPreview(
          await call('GET /api/context', {
            query: { datetime: instantOf(day, '12:00', LUNAR_TZ), tz: LUNAR_TZ },
          }),
        )?.date;
        if (facts && facts.year >= LUNAR_YEARS.min && facts.year <= LUNAR_YEARS.max)
          return {
            year: facts.year,
            month: String(facts.month),
            day: String(facts.day),
            leap: facts.leap_month,
          };
      } catch {
        // the solar days stay on screen below; the fields are simply left empty
      }
      return blankLunar();
    };
    const [a, b] = await Promise.all([one(r.from), one(r.to)]);
    if (token === fillToken) {
      lunarFrom = a;
      lunarTo = b;
    }
  }

  onMount(() => {
    if (mode === 'lunar') void fillLunar(range);
  });

  function setMode(next: Mode) {
    mode = next;
    if (next === 'solar') {
      fromText = range?.from ?? '';
      toText = range?.to ?? '';
      lastFrom = fromText;
    } else void fillLunar(range);
  }

  function useWhole() {
    const next: DateRangeSetting = { from: SPAN.from, to: SPAN.to, entered_as: mode };
    onchange(next);
    fromText = next.from;
    toText = next.to;
    lastFrom = next.from;
    if (mode === 'lunar') void fillLunar(next);
  }

  function clear() {
    onchange(null);
    fromText = '';
    toText = '';
    lastFrom = '';
    void fillLunar(null);
  }

  // What the person sees wrong with what they typed (the saved range stays as it was).
  const solarFromBad = $derived(checkDay(fromText) === 'outside' ? outside() : undefined);
  const solarToBad = $derived.by(() => {
    if (checkDay(toText) === 'outside') return outside();
    return checkDay(fromText) === 'ok' && checkDay(toText) === 'ok' && toText < fromText
      ? t('rectify.setup.range.order')
      : undefined;
  });
  const lunarFromBad = $derived(
    doneFrom.state === 'ok' && checkDay(doneFrom.date) === 'outside' ? outside() : undefined,
  );
  const lunarToBad = $derived.by(() => {
    if (doneTo.state !== 'ok') return undefined;
    if (checkDay(doneTo.date) === 'outside') return outside();
    return doneFrom.state === 'ok' && doneTo.date < doneFrom.date
      ? t('rectify.setup.range.order')
      : undefined;
  });

  const days = $derived(range ? rangeDays(range.from, range.to) : 0);
  const level = $derived(range ? rangeLevel(range.from, range.to) : 'ok');
</script>

<div class="range">
  <Segmented
    label={t('rectify.setup.range.calendar')}
    options={[
      { value: 'solar', label: t('rectify.setup.range.solar') },
      { value: 'lunar', label: t('rectify.setup.range.lunar') },
    ]}
    bind:value={mode}
    onchange={setMode}
  />

  {#if mode === 'solar'}
    <div class="ends">
      <TextInput
        type="date"
        label={t('rectify.setup.range.from')}
        min={SPAN.from}
        max={SPAN.to}
        error={solarFromBad}
        bind:value={fromText}
      />
      <TextInput
        type="date"
        label={t('rectify.setup.range.to')}
        min={SPAN.from}
        max={SPAN.to}
        error={solarToBad}
        bind:value={toText}
      />
    </div>
  {:else}
    <div class="ends">
      <fieldset class="group">
        <legend>{t('rectify.setup.range.start')}</legend>
        <LunarDate bind:value={lunarFrom} onresolve={(r) => (doneFrom = r)} />
        {#if lunarFromBad}<p class="bad" role="alert">{lunarFromBad}</p>{/if}
      </fieldset>
      <fieldset class="group">
        <legend>{t('rectify.setup.range.end')}</legend>
        <LunarDate bind:value={lunarTo} onresolve={(r) => (doneTo = r)} />
        {#if lunarToBad}<p class="bad" role="alert">{lunarToBad}</p>{/if}
      </fieldset>
    </div>
  {/if}

  <div class="actions">
    <Button size="sm" onclick={useWhole}>
      {t('rectify.setup.range.whole', { from: SPAN.from, to: SPAN.to })}
    </Button>
    {#if range}<Button size="sm" variant="ghost" onclick={clear}>{t('rectify.setup.range.clear')}</Button>{/if}
  </div>

  <div class="inuse" aria-live="polite">
    {#if range}
      <p>
        {t('rectify.setup.range.inUse', {
          from: formatDate(range.from),
          to: formatDate(range.to),
          days,
          years: rangeYears(days),
        })}
      </p>
      {#if level === 'over20'}
        <p class="note" role="note">{t('rectify.setup.range.over20', { years: 20 })}</p>
      {:else if level === 'over60'}
        <p class="note" role="note">{t('rectify.setup.range.over60', { years: 60 })}</p>
      {/if}
    {:else}
      <p class="meta">{t('rectify.setup.range.none')}</p>
    {/if}
  </div>
</div>

<style>
  .range {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .ends {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: var(--sp-3) var(--sp-4) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .group legend {
    padding: 0 var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  /* Narrow: the nested box gives its width back to the fields (200% text). */
  @media (max-width: 30rem) {
    .group {
      padding-inline: 0;
      border-inline: 0;
      border-radius: 0;
    }
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .inuse p {
    margin: 0;
  }
  .meta {
    color: var(--c-ink-muted);
  }
  .note {
    margin-block-start: var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  .bad {
    margin: 0;
    color: var(--c-danger);
    font-size: var(--fs-sm);
  }
</style>
