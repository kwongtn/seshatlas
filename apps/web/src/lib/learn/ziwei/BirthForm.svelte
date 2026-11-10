<script lang="ts">
  // The sandbox person's birth (plan 5.3): a date, a 时辰 (twelve choices, never minutes), a gender, the zone of the birth clock and,
  // only when the person's 真太阳时 option is on, a place. Every field is optional: a missing one blocks the view with its reason and
  // nothing is guessed (a 紫微 chart without a 时辰 is `BIRTH_TIME_UNKNOWN`). The clock the as-of layers are read on is chosen here too.

  import { untrack } from 'svelte';
  import Select from '../../components/Select.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import TimeZoneField from '../../components/TimeZoneField.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import {
    BIRTH_YEAR_MAX,
    BIRTH_YEAR_MIN,
    type Gender,
    SHICHEN,
    SHICHEN_SPAN,
  } from '../sandbox.js';
  import type { ZiweiLab } from './lab.svelte.js';

  let { lab, loaded = false }: { lab: ZiweiLab; loaded?: boolean } = $props();
  const uid = $props.id();

  const solar = $derived(lab.head?.options.true_solar_time === true);
  const needsPlace = $derived(
    solar || (lab.error?.kind === 'typed' && lab.error.code === 'LONGITUDE_REQUIRED'),
  );
  const shichenOptions = $derived([
    { value: '', label: t('learn.zw.birth.unknown') },
    ...SHICHEN.map((b, i) => ({ value: String(i), label: `${b} · ${SHICHEN_SPAN[i]}` })),
  ]);
  const genderOptions = $derived([
    { value: '', label: t('learn.zw.birth.unknown') },
    { value: 'female', label: t('learn.zw.birth.female') },
    { value: 'male', label: t('learn.zw.birth.male') },
  ]);
  const asOfOptions = $derived([
    ...(lab.viewer
      ? [{ value: 'viewer', label: t('learn.zw.asof.viewer', { zone: lab.viewer }) }]
      : []),
    { value: 'birth', label: t('learn.zw.asof.birth', { zone: lab.birth.tz }) },
  ]);
  let latText = $state(String(untrack(() => lab.birth.place?.lat ?? '')));
  let lonText = $state(String(untrack(() => lab.birth.place?.lon ?? '')));
  const num = (text: string, min: number, max: number) => {
    const n = Number(text.trim());
    return text.trim() !== '' && Number.isFinite(n) && n >= min && n <= max ? n : undefined;
  };
  function setPlace() {
    const lat = num(latText, -90, 90);
    const lon = num(lonText, -180, 180);
    lab.setBirth({ place: lat !== undefined && lon !== undefined ? { lat, lon } : null });
  }
  const dateBad = $derived(
    lab.birth.date !== '' && !lab.known.date
      ? t('learn.zw.birth.dateRange', { from: String(BIRTH_YEAR_MIN), to: String(BIRTH_YEAR_MAX) })
      : undefined,
  );
</script>

<fieldset class="birth" aria-describedby="{uid}-note">
  <legend>
    {loaded ? t('learn.shell.person.birthLegend') : t('learn.zw.birth.legend', { name: t('learn.zw.sample.name') })}
  </legend>
  <p class="note" id="{uid}-note">
    {loaded ? t('learn.shell.person.birthNote') : t('learn.zw.sample.note', { place: t('learn.zw.sample.place') })}
  </p>
  <div class="grid">
    <TextInput
      label={t('learn.zw.birth.date')}
      type="date"
      min="{BIRTH_YEAR_MIN}-01-01"
      max="{BIRTH_YEAR_MAX}-12-31"
      value={lab.birth.date}
      error={dateBad}
      onchange={(e) => lab.setBirth({ date: e.currentTarget.value })}
    />
    <Select
      label={t('learn.zw.birth.shichen')}
      options={shichenOptions}
      value={lab.birth.shichen === null ? '' : String(lab.birth.shichen)}
      onchange={(e) => lab.setBirth({ shichen: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })}
    />
    <Select
      label={t('learn.zw.birth.gender')}
      options={genderOptions}
      value={lab.birth.gender ?? ''}
      onchange={(e) => lab.setBirth({ gender: (e.currentTarget.value || null) as Gender | null })}
    />
    <TimeZoneField
      label={t('learn.zw.birth.zone')}
      value={lab.birth.tz}
      onchange={(tz) => lab.setBirth({ tz })}
    />
    {#if needsPlace}
      <TextInput
        label={t('learn.zw.birth.lat')}
        inputmode="decimal"
        bind:value={latText}
        onchange={setPlace}
        hint={t('learn.zw.birth.placeHint')}
      />
      <TextInput label={t('learn.zw.birth.lon')} inputmode="decimal" bind:value={lonText} onchange={setPlace} />
    {/if}
    <Select
      label={t('learn.zw.asof.label')}
      options={asOfOptions}
      value={lab.asOf}
      onchange={(e) => lab.setAsOf(e.currentTarget.value as 'viewer' | 'birth')}
    />
  </div>
</fieldset>

<style>
  .birth {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-weight: var(--fw-medium);
  }
  .note {
    margin: 0 0 var(--sp-3);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
    gap: var(--sp-3);
  }
</style>
