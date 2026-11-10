<script lang="ts">
  // The sandbox person's birth (plan 5.3): a date, a birth time (optional: without it there is no hour pillar and the 起运 is approximate),
  // a gender, the zone of the birth clock and, only when the person's 真太阳时 option is on (natal only), a place. Every field is optional:
  // a missing one blocks the view with its reason, or is said in words, and nothing is guessed. The clock the as-of layers are read on is
  // chosen here too.
  import { untrack } from 'svelte';
  import Select from '../../components/Select.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import TimeZoneField from '../../components/TimeZoneField.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { BIRTH_YEAR_MAX, BIRTH_YEAR_MIN, type Gender } from '../sandbox.js';
  import type { BaziLab } from './lab.svelte.js';

  let { lab, loaded = false }: { lab: BaziLab; loaded?: boolean } = $props();
  const uid = $props.id();

  const solar = $derived(lab.head?.options.true_solar_time === true);
  const needsPlace = $derived(
    solar || (lab.error?.kind === 'typed' && lab.error.code === 'LONGITUDE_REQUIRED'),
  );
  const genderOptions = $derived([
    { value: '', label: t('learn.bz.birth.unknown') },
    { value: 'female', label: t('learn.bz.birth.female') },
    { value: 'male', label: t('learn.bz.birth.male') },
  ]);
  const asOfOptions = $derived([
    ...(lab.viewer
      ? [{ value: 'viewer', label: t('learn.bz.asof.viewer', { zone: lab.viewer }) }]
      : []),
    { value: 'birth', label: t('learn.bz.asof.birth', { zone: lab.birth.tz }) },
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
      ? t('learn.bz.birth.dateRange', { from: String(BIRTH_YEAR_MIN), to: String(BIRTH_YEAR_MAX) })
      : undefined,
  );
</script>

<fieldset class="birth" aria-describedby="{uid}-note">
  <legend>
    {loaded ? t('learn.shell.person.birthLegend') : t('learn.bz.birth.legend', { name: t('learn.bz.sample.name') })}
  </legend>
  <p class="note" id="{uid}-note">
    {loaded ? t('learn.shell.person.birthNote') : t('learn.bz.sample.note', { place: t('learn.bz.sample.place') })}
  </p>
  <div class="grid">
    <TextInput
      label={t('learn.bz.birth.date')}
      type="date"
      min="{BIRTH_YEAR_MIN}-01-01"
      max="{BIRTH_YEAR_MAX}-12-31"
      value={lab.birth.date}
      error={dateBad}
      onchange={(e) => lab.setBirth({ date: e.currentTarget.value })}
    />
    <TextInput
      label={t('learn.bz.birth.time')}
      type="time"
      value={lab.birth.time ?? ''}
      hint={t('learn.bz.birth.timeHint')}
      onchange={(e) => lab.setBirth({ time: e.currentTarget.value === '' ? null : e.currentTarget.value })}
    />
    <Select
      label={t('learn.bz.birth.gender')}
      options={genderOptions}
      value={lab.birth.gender ?? ''}
      onchange={(e) => lab.setBirth({ gender: (e.currentTarget.value || null) as Gender | null })}
    />
    <TimeZoneField
      label={t('learn.bz.birth.zone')}
      value={lab.birth.tz}
      onchange={(tz) => lab.setBirth({ tz })}
    />
    {#if needsPlace}
      <TextInput
        label={t('learn.bz.birth.lat')}
        inputmode="decimal"
        bind:value={latText}
        onchange={setPlace}
        hint={t('learn.bz.birth.placeHint')}
      />
      <TextInput label={t('learn.bz.birth.lon')} inputmode="decimal" bind:value={lonText} onchange={setPlace} />
    {/if}
    <Select
      label={t('learn.bz.asof.label')}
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
