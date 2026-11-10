<script lang="ts">
  // The controls of the Western lab (plan 5.1, 5.3, 7): every one is the kit's `AxisSlider` (a native range with a typed twin and step
  // buttons, so dragging is never required), or a native select, switch or picker. Grabbing any of them makes the scene manual.
  import { HOUSE_SYSTEMS } from '@seshatlas/core';
  import Button from '../../components/Button.svelte';
  import Select from '../../components/Select.svelte';
  import Switch from '../../components/Switch.svelte';
  import TimeZoneField from '../../components/TimeZoneField.svelte';
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import AxisSlider from '../AxisSlider.svelte';
  import { formatIsoDate, formatTimeOfDay, parseIsoDate, parseTimeOfDay } from '../axis-format.js';
  import { planView } from '../granularity.js';
  import {
    DATE_MAX,
    DATE_MIN,
    LAT_MAX,
    LAT_MIN,
    LON_MAX,
    LON_MIN,
    OFFSET_MAX_H,
    OFFSET_MIN_H,
    POLAR_CIRCLE,
  } from '../sandbox.js';
  import type { WesternLab } from './lab.svelte.js';
  import { offsetText } from './zone.js';

  let { lab }: { lab: WesternLab } = $props();
  const uid = $props.id();
  const keysId = `${uid}-keys`;

  // Which controls this view can use, and why one is off, comes from the kit's table of plan 5.3.
  const placed = $derived(lab.timeKnown && lab.placeKnown);
  const plan = $derived(
    planView(
      placed ? 'western-houses' : 'western-planets',
      { date: true, time: lab.timeKnown, place: placed, zone: lab.timeKnown },
      false,
    ),
  );
  const off = (id: string) => plan.controls.find((c) => c.id === id);
  const reason = (id: string): string | undefined => {
    const c = off(id);
    return c && !c.enabled && c.reasonKey ? t(c.reasonKey as MessageKey, { facts: '' }) : undefined;
  };

  const side = (v: number, pos: string, neg: string) =>
    t(v >= 0 ? (pos as MessageKey) : (neg as MessageKey));
  const abs1 = (v: number) => Math.abs(v).toFixed(1);
  const systems = HOUSE_SYSTEMS.map((s) => ({
    value: s,
    label: t(`charts.house.${s}` as MessageKey),
  }));
</script>

<div class="controls">
  <p class="hint" id={keysId}>{t('learn.west.keys')}</p>
  <div class="group">
    <AxisSlider
      name={t('learn.west.date')}
      unit={t('learn.west.date.unit')}
      min={DATE_MIN}
      max={DATE_MAX}
      step={1}
      pageStep={30}
      stepText={t('learn.west.date.step')}
      pageText={t('learn.west.date.page')}
      twin="date"
      value={lab.day}
      format={formatIsoDate}
      parse={parseIsoDate}
      valueText={formatIsoDate}
      help={false}
      describedby={keysId}
      onchange={(v) => lab.setDay(v)}
      ongrab={() => lab.grab('date')}
    />
    <p class="hint">{t('learn.west.date.range')}</p>
    {#if lab.clamped}<p class="hint" role="status">{t('learn.west.date.clamped')}</p>{/if}
  </div>

  <div class="group">
    <AxisSlider
      name={t('learn.west.time')}
      unit={t('learn.west.time.unit')}
      min={0}
      max={1439}
      step={1}
      pageStep={60}
      stepText={t('learn.west.time.step')}
      pageText={t('learn.west.time.page')}
      twin="time"
      value={lab.minutes}
      format={(m) => formatTimeOfDay(m)}
      parse={(s) => parseTimeOfDay(s)}
      valueText={(m) => t('learn.west.time.value', { time: formatTimeOfDay(m) })}
      help={false}
      describedby={keysId}
      disabled={!lab.timeKnown}
      onchange={(v) => lab.setMinutes(v)}
      ongrab={() => lab.grab('time')}
    />
    <Switch
      label={t('learn.west.known')}
      checked={lab.timeKnown}
      onchange={(on) => lab.setTimeKnown(on)}
    />
    {#if !lab.timeKnown}<p class="hint">{t('learn.west.known.off')}</p>{/if}
    {#if reason('zone') && !lab.timeKnown}<p class="hint">{reason('zone')}</p>{/if}
  </div>

  <div class="group">
    <TimeZoneField
      label={t('learn.west.zone')}
      value={lab.zoneId}
      hint={t('learn.west.zone.explain')}
      onchange={(z) => lab.setZone(z)}
    />
    <Switch
      label={t('learn.west.whatIf')}
      hint={t('learn.west.whatIf.hint')}
      help="app:learn-what-if-offset"
      helpSubject="chart"
      checked={lab.whatIf}
      onchange={(on) => lab.setWhatIf(on)}
    />
    {#if lab.whatIf}
      <AxisSlider
        name={t('learn.west.offset')}
        unit={t('learn.west.offset.unit')}
        min={OFFSET_MIN_H}
        max={OFFSET_MAX_H}
        step={0.25}
        pageStep={1}
        stepText={t('learn.west.offset.step')}
        pageText={t('learn.west.offset.page')}
        value={lab.offsetH}
        valueText={(h) => t('learn.west.offset.value', { offset: offsetText(Math.round(h * 4) * 900) })}
        help={false}
        describedby={keysId}
        onchange={(v) => lab.setOffsetH(v)}
        ongrab={() => lab.grab('offset')}
      />
    {/if}
  </div>

  <div class="group">
    <AxisSlider
      name={t('learn.west.lat')}
      unit={t('learn.west.lat.unit')}
      min={LAT_MIN}
      max={LAT_MAX}
      step={0.1}
      pageStep={1}
      stepText={t('learn.west.lat.step')}
      pageText={t('learn.west.lat.page')}
      value={lab.lat}
      ticks={[
        { value: -POLAR_CIRCLE, label: String(-POLAR_CIRCLE) },
        { value: 0, label: '0' },
        { value: POLAR_CIRCLE, label: String(POLAR_CIRCLE) },
      ]}
      valueText={(v) =>
        t('learn.west.lat.value', {
          degrees: abs1(v),
          side: side(v, 'learn.west.side.north', 'learn.west.side.south'),
        })}
      help={false}
      describedby={keysId}
      disabled={!placed}
      onchange={(v) => lab.setLat(v)}
      ongrab={() => lab.grab('lat')}
    />
    <div class="scale" aria-hidden="true"><span class="polar south"></span><span class="polar north"></span></div>
    <p class="hint">{t('learn.west.lat.polar', { limit: POLAR_CIRCLE })}</p>
    {#if reason('place') && !placed}<p class="hint">{reason('place')}</p>{/if}
  </div>

  <div class="group">
    <AxisSlider
      name={t('learn.west.lon')}
      unit={t('learn.west.lon.unit')}
      min={LON_MIN}
      max={LON_MAX}
      step={0.1}
      pageStep={1}
      stepText={t('learn.west.lon.step')}
      pageText={t('learn.west.lon.page')}
      value={lab.lon}
      valueText={(v) =>
        t('learn.west.lon.value', {
          degrees: abs1(v),
          side: side(v, 'learn.west.side.east', 'learn.west.side.west'),
        })}
      help={false}
      describedby={keysId}
      disabled={!placed}
      onchange={(v) => lab.setLon(v)}
      ongrab={() => lab.grab('lon')}
    />
    <p class="hint">{t('learn.west.lon.explain')}</p>
  </div>

  <div class="group">
    <Select
      label={t('learn.west.system')}
      options={systems}
      value={lab.system}
      disabled={!placed}
      onchange={(e: Event) => lab.setSystem((e.currentTarget as HTMLSelectElement).value as (typeof HOUSE_SYSTEMS)[number])}
    />
    <Switch
      label={t('learn.west.ghost')}
      hint={t('learn.west.ghost.hint')}
      help="app:learn-ghost"
      helpSubject="chart"
      checked={lab.ghostOn}
      onchange={(on) => lab.setGhost(on)}
    />
    <Button variant="secondary" onclick={() => lab.commit()}>{t('learn.west.commit')}</Button>
  </div>
</div>

<style>
  .controls {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    min-width: 0;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .hint {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  /* The polar range of the latitude scale, shaded and hatched (not colour alone): 66.56 to 89 degrees of 178. */
  .scale {
    position: relative;
    display: flex;
    justify-content: space-between;
    height: 0.5rem;
    margin-inline: 2.9rem;
  }
  .polar {
    display: block;
    width: 13.7%;
    height: 100%;
    border: 1px solid var(--c-line-strong);
    background: repeating-linear-gradient(45deg, var(--c-line) 0 3px, transparent 3px 6px);
  }
</style>
