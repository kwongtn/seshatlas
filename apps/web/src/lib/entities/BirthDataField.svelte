<script lang="ts">
  // Birth data entry (SPEC §9): none, 公历 or 农历, how well the time is known, the zone, a place
  // typed by hand and a source. A 公历 date shows its 农历 date live; a 农历 date shows the 公历 day it
  // falls on, or says the calendar has no such day. Both come from the server's lunar provider
  // (GET /api/context, GET /api/birth/lunar-to-solar): nothing calendrical is computed in the browser,
  // and nothing is geocoded.
  import { type EntityView, isValidTimeZone } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import TimeZoneField from '../components/TimeZoneField.svelte';
  import { t, zhText as zh, zhLang } from '../i18n/index.svelte.js';
  import { formatDate } from '../llm/labels.js';
  import Provenance from '../rectify/adopt/Provenance.svelte';
  import BirthDates from './BirthDates.svelte';
  import ChoiceList from './ChoiceList.svelte';
  import {
    type BirthDraft,
    hidesTime,
    instantOf,
    type LunarFacts,
    type LunarYmd,
    lunarDayName,
    lunarLabel,
    lunarMonthName,
    lunarOfPreview,
    lunarTarget,
    TIME_KNOWN,
  } from './entity.js';

  interface Props {
    value: BirthDraft;
    /** Messages by pointer (`birth/lunar`, `birth/location/lat`). */
    errors?: Map<string, string>;
    /** The stored birth when editing, shown in both calendars. */
    stored?: Pick<EntityView, 'birth' | 'birth_lunar'> | null;
  }
  let { value = $bindable(), errors = new Map(), stored = null }: Props = $props();

  const DEBOUNCE_MS = 300;
  const err = (key: string) => errors.get(key);
  const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: `${lunarMonthName(i + 1)} (${i + 1})`,
  }));
  const DAY_OPTIONS = Array.from({ length: 30 }, (_, i) => ({
    value: String(i + 1),
    label: `${lunarDayName(i + 1)} (${i + 1})`,
  }));

  type Preview =
    | { kind: 'idle' | 'busy' | 'off' | 'failed' }
    | { kind: 'lunar'; facts: LunarFacts }
    | { kind: 'solar'; date: string }
    | { kind: 'missing'; target: LunarYmd };
  let preview = $state.raw<Preview>({ kind: 'idle' });

  const lunarOn = async (date: string, tz: string, signal: AbortSignal) =>
    lunarOfPreview(
      await call('GET /api/context', {
        query: { datetime: instantOf(date, '12:00', tz), tz },
        signal,
      }),
    );

  // Re-runs on every change to the date fields; the previous request (or search) is aborted.
  $effect(() => {
    const { calendar, date, tz } = value;
    const target = lunarTarget(value);
    const solar = calendar === 'solar' && /^\d{4}-\d{2}-\d{2}$/.test(date);
    if (!isValidTimeZone(tz) || (!solar && !target)) {
      preview = { kind: 'idle' };
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      preview = { kind: 'busy' };
      try {
        let next: Preview;
        if (solar) {
          const facts = await lunarOn(date, tz, ctrl.signal);
          next = facts ? { kind: 'lunar', facts } : { kind: 'off' };
        } else {
          // One dry-run request; the server converts with the calendar it will use when saving.
          const goal = target as LunarYmd;
          const r = await call('GET /api/birth/lunar-to-solar', {
            query: {
              year: goal.year,
              month: goal.month,
              day: goal.day,
              leap_month: goal.leap_month,
              tz,
            },
            signal: ctrl.signal,
          });
          next =
            r.found && r.solar_date
              ? { kind: 'solar', date: r.solar_date }
              : { kind: 'missing', target: goal };
        }
        if (!ctrl.signal.aborted) preview = next;
      } catch {
        if (!ctrl.signal.aborted) preview = { kind: 'failed' };
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  });

  // Switching calendars carries the date across when the other calendar's date is already known.
  function switchCalendar(next: BirthDraft['calendar']) {
    if (next === 'lunar' && preview.kind === 'lunar') {
      const l = preview.facts.date;
      value.lunar_year = l.year;
      value.lunar_month = String(l.month);
      value.lunar_day = String(l.day);
      value.leap_month = l.leap_month;
    } else if (next === 'solar' && preview.kind === 'solar') value.date = preview.date;
  }
</script>

<div class="birth stack" id="birth">
  <Segmented
    label={t('entities.birth.calendar')}
    options={[
      { value: 'none', label: t('entities.birth.calendarNone') },
      { value: 'solar', label: t('entities.birth.solarName') },
      { value: 'lunar', label: t('entities.birth.lunarName') },
    ]}
    bind:value={value.calendar}
    onchange={switchCalendar}
  />

  {#if value.calendar !== 'none'}
    <ChoiceList
      label={t('entities.birth.timeKnown')}
      options={TIME_KNOWN.map((k) => ({ value: k, label: t('entities.birth.tk', { k }), description: t('entities.birth.tkHint', { k }) }))}
      bind:value={value.time_known}
      hint={t('entities.birth.timeKnownHint')}
    />

    {#if value.calendar === 'solar'}
      <div class="row">
        <TextInput type="date" label={t('entities.birth.date')} bind:value={value.date} error={err('birth/datetime')} />
        {#if !hidesTime(value.time_known)}
          <TextInput type="time" label={t('entities.birth.time')} bind:value={value.time} error={err('birth/time')} />
        {/if}
      </div>
    {:else}
      <fieldset class="group">
        <legend>{t('entities.birth.lunarDate')}</legend>
        <div class="row three">
          <TextInput
            type="number"
            inputmode="numeric"
            min={1901}
            max={2099}
            step={1}
            label={t('entities.birth.lunarYear')}
            hint={t('entities.birth.lunarYearHint')}
            bind:value={value.lunar_year}
            error={err('birth/lunar')}
          />
          <Select label={t('entities.birth.lunarMonth')} options={MONTH_OPTIONS} bind:value={value.lunar_month} />
          <Select label={t('entities.birth.lunarDay')} options={DAY_OPTIONS} bind:value={value.lunar_day} />
        </div>
        <Switch label={t('entities.birth.leap')} hint={t('entities.birth.leapHint')} bind:checked={value.leap_month} />
        {#if !hidesTime(value.time_known)}
          <div class="row">
            <TextInput type="time" label={t('entities.birth.time')} hint={t('entities.birth.lunarTimeHint')} bind:value={value.time} error={err('birth/time')} />
          </div>
        {/if}
      </fieldset>
    {/if}

    <p class="preview" class:warn={preview.kind === 'missing'} aria-live="polite">
      {#if preview.kind === 'busy'}
        <span class="meta">{t('entities.birth.checking')}</span>
      {:else if preview.kind === 'lunar'}
        <span lang={zhLang()}>{t('entities.birth.lunarPreview', { date: zh(lunarLabel(preview.facts.date)), ganzhi: zh(preview.facts.ganzhi.year) })}</span>
      {:else if preview.kind === 'solar'}
        {t('entities.birth.solarPreview', { date: formatDate(preview.date) })}
      {:else if preview.kind === 'missing'}
        {t('entities.birth.lunarMissing', { date: zh(lunarLabel(preview.target)) })}
      {:else if preview.kind === 'off'}
        <span class="meta">{t('entities.birth.lunarOnSave')}</span>
      {:else if preview.kind === 'failed'}
        <span class="meta">{t('entities.birth.previewFailed')}</span>
      {/if}
    </p>

    <TimeZoneField label={t('entities.birth.tz')} hint={t('entities.birth.tzHint')} bind:value={value.tz} error={err('birth/tz')} />

    <fieldset class="group">
      <legend>{t('entities.birth.place')} <span class="opt">{t('common.optional')}</span></legend>
      <TextInput label={t('entities.birth.placeName')} optional maxlength={200} bind:value={value.place} error={err('birth/location/name') ?? err('birth/location')} />
      <div class="row">
        <TextInput type="number" step="any" min={-90} max={90} label={t('entities.birth.lat')} optional bind:value={value.lat} error={err('birth/location/lat')} />
        <TextInput type="number" step="any" min={-180} max={180} label={t('entities.birth.lon')} optional bind:value={value.lon} error={err('birth/location/lon')} />
      </div>
      <p class="meta">{t('entities.birth.noLookup')}</p>
    </fieldset>

    <TextInput label={t('entities.birth.source')} optional hint={t('entities.birth.sourceHint')} maxlength={500} bind:value={value.source} error={err('birth/source')} />
    <Provenance reliability={value.reliability} source={value.source} layout="note" />
  {/if}

  {#if stored?.birth}
    <div class="stored">
      <p class="stored-h">{t('entities.birth.storedTitle')}</p>
      <BirthDates birth={stored.birth} lunar={stored.birth_lunar} />
    </div>
  {/if}
</div>

<style>
  .row {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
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
  .opt {
    margin-inline-start: var(--sp-1);
    color: var(--c-ink-muted);
    font-weight: var(--fw-regular);
  }
  .preview {
    min-height: 1.5em;
    padding-inline-start: var(--sp-3);
    border-inline-start: 3px solid var(--c-accent-soft);
    font-family: var(--font-serif);
  }
  .preview:empty {
    border-color: transparent;
  }
  .preview.warn {
    border-color: var(--c-warning);
    font-family: inherit;
  }
  .stored {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .stored-h {
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
