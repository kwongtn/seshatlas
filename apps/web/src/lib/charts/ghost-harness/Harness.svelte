<script lang="ts">
  // Test-only page: the Western wheel with a reference chart under it, driven by the query (?theme=dark&lang=zh-CN&ref=0). It holds the
  // marker GHOST_MARKER, which must never appear in the production build. The live chart is the reference with the Sun moved by a slider
  // (and the Moon half as far back), so the ghost, the arcs and the text twin can be seen to follow it.
  import '../../styles/tokens.css';
  import '../../styles/base.css';
  import { type WesternPayload, ZODIAC_SIGNS } from '@seshatlas/core';
  import { ghostDisplacements } from '@seshatlas/core/chartviz';
  import { onMount } from 'svelte';
  import { loadArea, setUiLocale } from '../../i18n/index.svelte.js';
  import ChartWheel from '../ChartWheel.svelte';
  import { westernWithHouses } from '../test-fixtures.js';

  const GHOST_MARKER = 'GHOST-HARNESS-ONLY';
  const query = new URLSearchParams(location.search);
  const theme = query.get('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  const lang = query.get('lang') ?? 'en';
  document.documentElement.lang = lang;

  type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
  let committed = $state<WesternPayload>();
  let ready = $state(false);
  let showGhost = $state(true);
  let withReference = $state(query.get('ref') !== '0');
  let sun = $state(Number(query.get('sun') ?? 3.2));

  onMount(async () => {
    await loadArea('charts');
    if (lang === 'zh-CN') await setUiLocale('zh-CN');
    committed = await westernWithHouses({ minor_aspects: true });
    ready = true;
  });

  /** A copy with the Sun moved by `sun` degrees and the Moon by half of it the other way. */
  function moved(p: WesternPayload, by: number): WesternPayload {
    const q = JSON.parse(JSON.stringify(p)) as WesternPayload;
    const n = q.natal as Ok;
    n.bodies = n.bodies.map((b) => {
      const d = b.body === 'sun' ? by : b.body === 'moon' ? -by / 2 : 0;
      if (!d) return b;
      const lon = Math.round(((((b.longitude + d) % 360) + 360) % 360) * 100) / 100;
      return {
        ...b,
        longitude: lon,
        sign: ZODIAC_SIGNS[Math.floor(lon / 30)] as typeof b.sign,
        degree: Math.round((lon % 30) * 100) / 100,
      };
    });
    return q;
  }
  const live = $derived(committed ? moved(committed, sun) : undefined);
  const twin = $derived(
    committed && live
      ? ghostDisplacements(committed, live).filter((m) => m.presence === 'both' && m.degrees !== 0)
      : [],
  );
</script>

<main>
  <h1>{GHOST_MARKER}</h1>
  {#if ready && committed && live}
    <section aria-labelledby="h-controls">
      <h2 id="h-controls">Controls</h2>
      <label>
        <input type="checkbox" bind:checked={showGhost} />
        Show the committed chart (ghost)
      </label>
      <label>
        <input type="checkbox" bind:checked={withReference} />
        Pass a reference chart
      </label>
      <label>
        Move the Sun by (degrees)
        <input type="range" min="-60" max="60" step="0.1" bind:value={sun} />
        <output id="sun-out">{sun}</output>
      </label>
    </section>
    <section aria-labelledby="h-wheel">
      <h2 id="h-wheel">Wheel</h2>
      <ChartWheel
        payload={live}
        reference={withReference ? committed : undefined}
        {showGhost}
        tableId="tables"
      />
    </section>
    <section id="tables" tabindex="-1" aria-labelledby="h-twin">
      <h2 id="h-twin">Moved since the committed chart</h2>
      <ul id="twin">
        {#each twin as m (m.body)}
          <li data-body={m.body}>
            {m.body}: {m.dm && m.dm.sign < 0 ? '-' : '+'}{m.dm?.degrees} deg {m.dm?.minutes} min
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</main>

<style>
  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: var(--sp-4, 1rem);
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 44px;
  }
</style>
