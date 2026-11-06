<script lang="ts">
  // "Add location" (SPEC §8.1 step 6, §5.2): off by default; a place name and/or decimal-degree
  // coordinates. "Use my current position" asks the browser only when pressed; the position is stored
  // with the reading and goes nowhere else (no geocoding, no map tiles).
  import type { Location } from '@seshatlas/core';
  import Button from '../components/Button.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import { coordText, fieldsOf, parseLocation } from './location.js';

  interface Props {
    /** The valid location, or null while off or incomplete. */
    location: Location | null;
    /** Findings by pointer (`location/lat`), for the page to block saving on. */
    problems?: Map<string, string>;
    /** Show findings for fields the person has not left yet (after a failed save). */
    submitted?: boolean;
  }
  let {
    location = $bindable(null),
    problems = $bindable(new Map()),
    submitted = false,
  }: Props = $props();

  const start = fieldsOf(location);
  let on = $state(location !== null);
  let name = $state(start.name);
  let lat = $state(start.lat);
  let lon = $state(start.lon);
  let touched = $state({ name: false, lat: false, lon: false });
  let status = $state('');
  let locating = $state(false);

  const parsed = $derived(on ? parseLocation({ name, lat, lon }) : null);
  $effect(() => {
    location = parsed?.location ?? null;
    problems = new Map(
      Object.entries(parsed?.problems ?? {}).map(([field, code]) => [
        `location/${field}`,
        t(`wizard.loc.err.${code}` as MessageKey),
      ]),
    );
  });
  const shown = (field: 'name' | 'lat' | 'lon') =>
    submitted || touched[field] ? problems.get(`location/${field}`) : undefined;

  function useHere() {
    if (!navigator.geolocation) {
      status = t('wizard.loc.unsupported');
      return;
    }
    locating = true;
    status = t('wizard.loc.locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        lat = coordText(pos.coords.latitude);
        lon = coordText(pos.coords.longitude);
        touched = { ...touched, lat: true, lon: true };
        locating = false;
        status = t('wizard.loc.found');
      },
      (err) => {
        locating = false;
        status = t(
          err.code === err.PERMISSION_DENIED
            ? 'wizard.loc.denied'
            : err.code === err.TIMEOUT
              ? 'wizard.loc.timeout'
              : 'wizard.loc.unavailable',
        );
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 0 },
    );
  }
</script>

<div class="location stack">
  <Switch label={t('wizard.loc.toggle')} hint={t('wizard.loc.toggleHint')} bind:checked={on} />
  {#if on}
    <div class="fields stack">
      <TextInput
        label={t('wizard.loc.name')}
        hint={t('wizard.loc.nameHint')}
        optional
        maxlength={300}
        autocomplete="off"
        bind:value={name}
        onblur={() => (touched.name = true)}
        error={shown('name')}
      />
      <div class="two-col">
        <TextInput
          label={t('wizard.loc.lat')}
          hint={t('wizard.loc.latHint')}
          inputmode="decimal"
          autocomplete="off"
          bind:value={lat}
          onblur={() => (touched.lat = true)}
          error={shown('lat')}
        />
        <TextInput
          label={t('wizard.loc.lon')}
          hint={t('wizard.loc.lonHint')}
          inputmode="decimal"
          autocomplete="off"
          bind:value={lon}
          onblur={() => (touched.lon = true)}
          error={shown('lon')}
        />
      </div>
      <div class="here stack">
        <div>
          <Button size="sm" loading={locating} onclick={useHere}>{t('wizard.loc.useHere')}</Button>
        </div>
        <p class="meta">{t('wizard.loc.useHereNote')}</p>
        <p class="meta" role="status" aria-live="polite">{status}</p>
      </div>
    </div>
  {/if}
</div>

<style>
  .two-col {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  }
  .here {
    gap: var(--sp-2);
  }
</style>
