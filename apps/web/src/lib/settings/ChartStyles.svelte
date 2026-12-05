<script lang="ts">
  // Settings > Charts > Appearance (ADR-0075): which chart style draws each family of pictures (the Western wheel, the 紫微 palaces,
  // the 八字 pictures, the Vedic squares, the calendar and cycle diagrams), from the installed chart-style packs. A style changes colours, symbols, line widths and a few labels, never
  // a calculation, so nothing recorded or stored changes when one is chosen. Each choice saves at once and shows a made-up sample
  // chart (drawn by the server with the same code as an export) in light and dark. A style that is no longer installed is said
  // so, and the default is drawn until another is chosen.
  import type { MethodSummary } from '@seshatlas/core';
  import { apiUrl } from '../api/client.svelte.js';
  import ErrorState from '../components/ErrorState.svelte';
  import Select from '../components/Select.svelte';
  import { compareText, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { sectionSave } from './save.svelte.js';

  let { methods }: { methods: readonly MethodSummary[] } = $props();

  const FAMILIES = ['western', 'ziwei', 'bazi', 'vedic', 'cycles'] as const;
  type Family = (typeof FAMILIES)[number];
  const DEFAULT_ID = 'chart-style-default';

  const styles = $derived(
    methods
      .filter((m) => m.adapter === 'chart-style')
      .sort((a, b) =>
        a.id === DEFAULT_ID
          ? -1
          : b.id === DEFAULT_ID
            ? 1
            : compareText(a.name, b.name) || compareText(a.id, b.id),
      ),
  );
  const wanted = (f: Family): string | undefined => settings.current?.chart_styles?.[f];
  const current = (f: Family): MethodSummary | undefined =>
    styles.find((m) => m.id === wanted(f)) ?? styles.find((m) => m.id === DEFAULT_ID) ?? styles[0];
  const gone = (f: Family): boolean => {
    const id = wanted(f);
    return id !== undefined && !styles.some((m) => m.id === id);
  };
  const label = (m: MethodSummary) =>
    m.id === DEFAULT_ID ? t('charts.style.default', { name: m.name }) : m.name;
  const family = (f: Family) => t(`charts.style.family.${f}`);

  const save = sectionSave();
  const failed = $state<Record<string, boolean>>({});

  async function choose(f: Family, id: string, el: HTMLSelectElement) {
    const next = { ...settings.current?.chart_styles };
    if (id === DEFAULT_ID) delete next[f];
    else next[f] = id;
    const name = styles.find((m) => m.id === id)?.name ?? id;
    const ok = await save.save(
      { chart_styles: next },
      { toast: t('charts.style.saved', { family: family(f), name }) },
    );
    // A failed save leaves the setting as it was, so the control goes back to it.
    if (!ok) el.value = current(f)?.id ?? DEFAULT_ID;
    for (const theme of ['light', 'dark']) failed[`${f}.${theme}`] = false;
  }

  const preview = (f: Family, m: MethodSummary, theme: 'light' | 'dark') =>
    apiUrl('GET /api/chart-styles/preview', { query: { family: f, style: m.ref, theme } });
</script>

{#if styles.length}
  <SettingsSection id="chart-appearance" title={t('charts.style.title')} lead={t('charts.style.lead')}>
    {#if save.error}<ErrorState error={save.error} compact />{/if}
    {#each FAMILIES as f (f)}
      {@const m = current(f)}
      {#if m}
        <fieldset class="group">
          <legend id="chart-appearance-{f}" data-index>{family(f)}</legend>
          <Select
            label={t('charts.style.choose')}
            value={m.id}
            options={styles.map((s) => ({ value: s.id, label: label(s) }))}
            onchange={(e) => choose(f, e.currentTarget.value, e.currentTarget)}
          />
          {#if gone(f)}
            <p class="notice" role="note">{t('charts.style.fallback', { wanted: wanted(f) ?? '' })}</p>
          {/if}
          <p class="meta">
            <span>{t('charts.style.version', { version: m.version })}</span>
            {#if m.publisher}<span>{t('charts.style.publisher', { publisher: m.publisher })}</span>{/if}
            {#if m.license_spdx}<span>{t('charts.style.licence', { spdx: m.license_spdx })}</span>{/if}
          </p>
          {#if m.description}<p class="about">{m.description}</p>{/if}
          <div class="previews" role="group" aria-label={t('charts.style.previewTitle', { family: family(f) })}>
            {#each ['light', 'dark'] as const as theme (theme)}
              <figure>
                {#if failed[`${f}.${theme}`]}
                  <p class="fail" role="status">{t('charts.style.previewFailed')}</p>
                {:else}
                  <img
                    src={preview(f, m, theme)}
                    alt={t('charts.style.previewAlt', { family: family(f), name: m.name, theme: t(`charts.style.preview.${theme}`) })}
                    loading="lazy"
                    onerror={() => (failed[`${f}.${theme}`] = true)}
                  />
                {/if}
                <figcaption>{t(`charts.style.preview.${theme}`)}</figcaption>
              </figure>
            {/each}
          </div>
        </fieldset>
      {/if}
    {/each}
    <p class="note">{t('charts.style.previewNote')} {t('charts.style.fileNote')}</p>
  </SettingsSection>
{/if}

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  legend {
    padding: 0 var(--sp-2);
    font-weight: var(--fw-medium);
  }
  .meta,
  .about,
  .note {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-4);
  }
  .notice {
    margin: 0;
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  .previews {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
    gap: var(--sp-3);
  }
  figure {
    margin: 0;
    min-width: 0;
  }
  img {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--c-line);
    border-radius: var(--r-sm);
  }
  figcaption {
    margin-top: var(--sp-1);
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  .fail {
    margin: 0;
    padding: var(--sp-4);
    border: 1px dashed var(--c-line);
    border-radius: var(--r-sm);
    font-size: var(--fs-sm);
  }
</style>
