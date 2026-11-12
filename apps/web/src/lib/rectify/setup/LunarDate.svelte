<script lang="ts">
  // One 农历 day (year, month, day, leap month) and the solar day it falls on. The conversion is the server's own calendar
  // (GET /api/birth/lunar-to-solar): nothing calendrical is computed in the browser, as in the birth form. The parent hears the
  // outcome through `onresolve` and decides what to save.
  import { untrack } from 'svelte';
  import { call } from '../../api/client.svelte.js';
  import Select from '../../components/Select.svelte';
  import Switch from '../../components/Switch.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { lunarDayName, lunarMonthName } from '../../entities/entity.js';
  import { t } from '../../i18n/index.svelte.js';
  import { formatDate } from '../../llm/labels.js';
  import { LUNAR_TZ, LUNAR_YEARS, type LunarDraft, lunarYear, type Resolved } from './setup.js';

  interface Props {
    value: LunarDraft;
    onresolve: (r: Resolved) => void;
  }
  let { value = $bindable(), onresolve }: Props = $props();

  const DEBOUNCE_MS = 250;
  const MONTHS = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: `${lunarMonthName(i + 1)} (${i + 1})`,
  }));
  const DAYS = Array.from({ length: 30 }, (_, i) => ({
    value: String(i + 1),
    label: `${lunarDayName(i + 1)} (${i + 1})`,
  }));

  let shown = $state.raw<Resolved>({ state: 'idle' });
  const typedYear = $derived(value.year !== '' && value.year != null);
  const yearBad = $derived(typedYear && lunarYear(value) === null);

  // Runs on every change of the four fields; the previous request is aborted.
  $effect(() => {
    const year = lunarYear(value);
    const { month, day, leap } = value;
    const say = (r: Resolved) => {
      shown = r;
      untrack(() => onresolve(r));
    };
    if (year === null) {
      say({ state: 'idle' });
      return;
    }
    say({ state: 'busy' });
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await call('GET /api/birth/lunar-to-solar', {
          query: { year, month: Number(month), day: Number(day), leap_month: leap, tz: LUNAR_TZ },
          signal: ctrl.signal,
        });
        if (!ctrl.signal.aborted)
          say(r.found && r.solar_date ? { state: 'ok', date: r.solar_date } : { state: 'missing' });
      } catch {
        if (!ctrl.signal.aborted) say({ state: 'failed' });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  });
</script>

<div class="lunar">
  <div class="row">
    <TextInput
      type="number"
      inputmode="numeric"
      step={1}
      min={LUNAR_YEARS.min}
      max={LUNAR_YEARS.max}
      label={t('rectify.setup.range.lunarYear')}
      hint={t('rectify.setup.range.lunarYearHint', { from: LUNAR_YEARS.min, to: LUNAR_YEARS.max })}
      error={yearBad ? t('rectify.setup.range.lunarYearBad', { from: LUNAR_YEARS.min, to: LUNAR_YEARS.max }) : undefined}
      bind:value={value.year}
    />
    <Select label={t('rectify.setup.range.lunarMonth')} options={MONTHS} bind:value={value.month} />
    <Select label={t('rectify.setup.range.lunarDay')} options={DAYS} bind:value={value.day} />
  </div>
  <Switch label={t('rectify.setup.range.leap')} bind:checked={value.leap} />
  <p class="status" class:warn={shown.state === 'missing' || shown.state === 'failed'} aria-live="polite">
    {#if shown.state === 'busy'}
      {t('rectify.setup.range.checking')}
    {:else if shown.state === 'ok'}
      {t('rectify.setup.range.solarIs', { date: formatDate(shown.date) })}
    {:else if shown.state === 'missing'}
      {t('rectify.setup.range.missing')}
    {:else if shown.state === 'failed'}
      {t('rectify.setup.range.failed')}
    {/if}
  </p>
</div>

<style>
  .lunar {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .row {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
  }
  .status {
    margin: 0;
    min-block-size: 1.5em;
    color: var(--c-ink-muted);
  }
  .status.warn {
    color: var(--c-ink);
    border-inline-start: 3px solid var(--c-warning);
    padding-inline-start: var(--sp-3);
  }
</style>
