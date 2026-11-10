<script lang="ts">
  // Test-only page: every part of the controls kit on one screen, driven by the query (?theme=dark&lang=zh-CN). It holds the
  // marker HARNESS_MARKER, which must never appear in the production build.
  import '../../styles/tokens.css';
  import '../../styles/base.css';
  import { onDestroy, onMount } from 'svelte';
  import { loadArea, setUiLocale, t } from '../../i18n/index.svelte.js';
  import AxisSlider from '../AxisSlider.svelte';
  import { Announcer } from '../announcer.svelte.js';
  import {
    dayNumber,
    formatIsoDate,
    formatTimeOfDay,
    parseIsoDate,
    parseTimeOfDay,
  } from '../axis-format.js';
  import ClockReadout from '../ClockReadout.svelte';
  import { realClock } from '../clock.js';
  import GranularitySelector from '../GranularitySelector.svelte';
  import { planView, type Unit } from '../granularity.js';
  import LiveControls from '../LiveControls.svelte';
  import LiveRegion from '../LiveRegion.svelte';
  import { motion } from '../motion.svelte.js';
  import ReduceMotionSwitch from '../ReduceMotionSwitch.svelte';
  import { SceneTime } from '../scene-time.svelte.js';

  const HARNESS_MARKER = 'LEARN-HARNESS-ONLY';
  const query = new URLSearchParams(location.search);
  const theme = query.get('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  const lang = query.get('lang') ?? 'en';
  document.documentElement.lang = lang;

  let ready = $state(false);
  onMount(async () => {
    await loadArea('learn');
    if (lang === 'zh-CN') await setUiLocale('zh-CN');
    ready = true;
  });

  let lat = $state(51.5);
  let playing = $state(false);
  let day = $state(dayNumber(1995, 3, 2));
  let minutes = $state(14 * 60 + 35);
  let unit = $state<Unit>('shichen');
  let extension = $state(false);
  const known = { date: true, time: true, place: true, zone: true, gender: true, shichen: true };
  const plan = $derived(planView('ziwei-fine', known, extension));

  let ticks = $state(0);
  let grabs = $state(0);
  const announcer = new Announcer(realClock);
  const scene = new SceneTime({
    clock: realClock,
    layers: { unit: 'shichen' },
    onTick: (e) => {
      // The first `configure` is the selector's own effect at mount, not the clock.
      if (e.reason !== 'configure') ticks++;
    },
  });
  onDestroy(() => scene.destroy());
  $effect(() => scene.configure({ unit }));

  const clockText = $derived(formatTimeOfDay(Math.floor((scene.value % 86_400_000) / 60_000)));
</script>

<main>
  <h1>{HARNESS_MARKER}</h1>
  {#if ready}
    <section aria-labelledby="h-axes">
      <h2 id="h-axes">Axes</h2>
      <AxisSlider
        name="Latitude"
        unit="degrees"
        bind:value={lat}
        min={-90}
        max={90}
        step={0.1}
        pageStep={1}
        stepText="0.1 degree"
        pageText="1 degree"
        playable
        bind:playing
        valueText={(v) => `${v} degrees ${v < 0 ? 'south' : 'north'}`}
        ticks={[
          { value: -90, label: '90 S' },
          { value: 0, label: 'Equator' },
          { value: 90, label: '90 N' },
        ]}
        ongrab={() => grabs++}
      />
      <AxisSlider
        name="Date"
        unit="days"
        bind:value={day}
        min={dayNumber(1800, 1, 1)}
        max={dayNumber(2399, 12, 31)}
        step={1}
        pageStep={30}
        stepText="1 day"
        pageText="30 days"
        twin="date"
        format={formatIsoDate}
        parse={parseIsoDate}
        valueText={(v) => `${formatIsoDate(v)}`}
        help={false}
        describedby="shared-keys"
      />
      <AxisSlider
        name="Time of day"
        unit="minutes"
        bind:value={minutes}
        min={0}
        max={1439}
        step={1}
        pageStep={60}
        stepText="1 minute"
        pageText="1 hour"
        twin="time"
        format={(v) => formatTimeOfDay(v)}
        parse={(s) => parseTimeOfDay(s)}
        help={false}
        describedby="shared-keys"
        ongrab={() => scene.grab()}
      />
      <p id="shared-keys">{t('learn.slider.help', { step: '1 unit', page: 'the next larger unit' })}</p>
      <p>Latitude <output id="lat-out">{lat}</output>, date <output id="day-out">{day}</output>, minutes <output id="min-out">{minutes}</output>, grabs <output id="grabs">{grabs}</output></p>
    </section>

    <section aria-labelledby="h-gran">
      <h2 id="h-gran">Step size</h2>
      <GranularitySelector {plan} bind:value={unit} bind:extension />
      <p>Unit <output id="unit-out">{unit}</output></p>
    </section>

    <section aria-labelledby="h-live">
      <h2 id="h-live">Live</h2>
      <ClockReadout text={clockText} mode={scene.mode} />
      <LiveControls {scene} onread={() => announcer.read('Summary of the scene')} />
      <LiveRegion {announcer} />
      <p>Ticks <output id="ticks">{ticks}</output>, scene mode <output id="mode">{scene.mode}</output>, scene value <output id="scene-value">{scene.value}</output></p>
    </section>

    <section aria-labelledby="h-motion">
      <h2 id="h-motion">Motion</h2>
      <ReduceMotionSwitch />
      <p>Reduced <output id="reduced">{motion.reduced ? 'yes' : 'no'}</output></p>
    </section>
  {/if}
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    max-width: 44rem;
    margin: 0 auto;
    padding: var(--gutter);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
</style>
