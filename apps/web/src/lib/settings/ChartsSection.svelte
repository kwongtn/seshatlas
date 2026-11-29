<script lang="ts">
  // Chart options (SPEC §12.4-12.6, ADR-0047, ADR-0055): loads what the form needs, then shows it. The chart
  // settings with the keys the person set, the methods (for the schools and presets of the chart-data pack in
  // use), that pack's data (aspects and bodies) and the ephemeris status. A part that fails to load only
  // takes its own choices away; nothing here blocks the rest.
  import type { EphemerisStatus, MethodDataView } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { loadMethodData, loadMethods } from '../methods/api.js';
  import ChartStyles from './ChartStyles.svelte';
  import ChartsForm from './ChartsForm.svelte';
  import DiagramPicker from './DiagramPicker.svelte';
  import SettingsSection from './SettingsSection.svelte';

  const load = resource(async (signal) => {
    const view = await call('GET /api/settings/charts', { signal });
    const [methods, ephemeris] = await Promise.all([
      loadMethods(signal),
      call('GET /api/ephemeris', { signal }).catch((): EphemerisStatus | null => null),
    ]);
    // The pack in use of an adapter, and its data: the western presets, aspects and bodies (the orbs and the extra bodies), and the
    // Mesoamerican correlation and Aztec alignment rows, and the Vedic dasha systems and year lengths. A pack whose data does not load takes only its own choices away.
    const dataOf = (adapter: string): Promise<MethodDataView | null> => {
      const pack =
        methods.find((m) => m.adapter === adapter && m.active) ??
        methods.find((m) => m.adapter === adapter && m.default);
      return pack ? loadMethodData(pack.ref).catch(() => null) : Promise.resolve(null);
    };
    const [westData, mmData, vedicData] = await Promise.all([
      dataOf('western-astrology'),
      dataOf('mesoamerican'),
      dataOf('vedic'),
    ]);
    return { view, methods, ephemeris, westData, mmData, vedicData };
  });
</script>

{#if load.data}
  <ChartsForm {...load.data} />
  <ChartStyles methods={load.data.methods} />
  <DiagramPicker />
{:else}
  <SettingsSection id="charts" title={t('charts.set.title')} lead={t('charts.set.lead')}>
    {#if load.error}
      <ErrorState compact error={load.error} onretry={load.retry} />
    {:else}
      <Skeleton lines={6} />
    {/if}
  </SettingsSection>
{/if}
