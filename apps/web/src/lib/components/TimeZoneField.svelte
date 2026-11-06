<script lang="ts">
  // IANA zone picker: type-ahead over the zones this browser knows, matched on any part
  // ("kuala", "asia/k", "lumpur").
  import Combobox from './Combobox.svelte';

  interface Props {
    label: string;
    value: string;
    hint?: string | undefined;
    error?: string | undefined;
    onchange?: (tz: string) => void;
  }
  let { label, value = $bindable(), hint, error, onchange }: Props = $props();

  const zones: string[] = (() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return ['UTC'];
    }
  })();

  let query = $state(value);
  $effect(() => {
    query = value;
  });

  const score = (q: string, tz: string) => {
    const hay = tz.toLowerCase().replaceAll('_', ' ');
    const needle = q.toLowerCase().replaceAll('_', ' ');
    if (hay === needle) return 100;
    if (hay.startsWith(needle)) return 50;
    const city = hay.slice(hay.lastIndexOf('/') + 1);
    if (city.startsWith(needle)) return 40;
    return hay.includes(needle) ? 10 : 0;
  };
</script>

<Combobox
  {label}
  {hint}
  {error}
  items={zones}
  getKey={(z) => z}
  getLabel={(z) => z.replaceAll('_', ' ')}
  {score}
  bind:query
  maxResults={30}
  onselect={(z) => {
    value = z;
    query = z;
    onchange?.(z);
  }}
/>
