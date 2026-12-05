<script lang="ts">
  // Settings > Charts > Pictures from imported packs (CP phase 3, ADR-0134 item 7; SPEC 12.18 "Import and choice"): the diagram packs an
  // administrator imported, with their credits, and one checkbox for each picture a pack draws. A tick saves `chart_diagrams.kinds` at once
  // (the person's own choice; installing a pack never adds one, ADR-0045 decision 3). A chosen kind that no listed pack draws any more
  // (removed, switched off, unreadable) is still listed, calmly, so that it can be unticked: it would show in no tab otherwise.
  // The group is rebuilt from the settings as last saved (never from what the form showed), and the boxes stay off while a save runs, so two
  // quick ticks cannot drop the first.
  import type { DiagramPackSummary } from '@seshatlas/core';
  import { diagramNameText, type PackKindId } from '@seshatlas/core/chartviz';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import { chosenKinds, diagramPacks } from '../charts/diagram-packs.svelte.js';
  import Badge from '../components/Badge.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { compareText, i18n, t } from '../i18n/index.svelte.js';
  import { PROVIDER_KEY } from './diagram-provider.js';
  import SettingsSection from './SettingsSection.svelte';
  import { sectionSave } from './save.svelte.js';

  const list = resource((signal) => call('GET /api/chart-diagrams', { signal }));
  const save = sectionSave();

  const packs = $derived(
    [...(list.data?.items ?? [])].sort(
      (a, b) =>
        compareText(nameOf(a), nameOf(b)) ||
        compareText(a.id, b.id) ||
        compareText(a.version, b.version),
    ),
  );
  const nameOf = (p: DiagramPackSummary) => diagramNameText(p.name, i18n.locale) ?? p.id;
  const chosen = $derived(chosenKinds());
  // Only once the list is read: a failed list says nothing about what is available.
  const missing = $derived(
    list.data
      ? chosen.filter((k) => !list.data?.items.some((p) => p.kinds.some((x) => x.kind === k)))
      : [],
  );

  async function toggle(kind: PackKindId, el: HTMLInputElement) {
    const on = el.checked;
    const kinds = on ? [...chosen, kind] : chosen.filter((k) => k !== kind);
    const ok = await save.save({ chart_diagrams: { kinds } }, { toast: t('settings.dp.saved') });
    // A failed save leaves the choice as it was, so the box goes back to it.
    if (!ok) el.checked = !on;
    // The chart page reads the list of packs once; it is asked again after a change so that a new pack shows without a reload.
    else diagramPacks.reset();
  }
</script>

<SettingsSection id="chart-diagrams" title={t('settings.dp.title')} lead={t('settings.dp.lead')}>
  {#if save.error}<ErrorState error={save.error} compact />{/if}
  {#if list.loading && !list.data}
    <Skeleton lines={3} />
  {:else if list.error}
    <ErrorState error={list.error} onretry={list.retry} compact />
  {:else}
    {#if packs.length === 0}
      <p class="meta">{t('settings.dp.empty')}</p>
    {/if}
    {#each packs as p (`${p.id}@${p.version}`)}
      <fieldset class="group">
        <legend id="chart-diagrams-{p.id}@{p.version}" data-index>{nameOf(p)}</legend>
        <p class="meta">
          <code>{p.id}@{p.version}</code>
          <span>{t('settings.dp.draws', { provider: t(PROVIDER_KEY[p.provider]) })}</span>
        </p>
        <p class="meta">{t('settings.dp.visible')}</p>
        {#if !p.shareable}
          <p><Badge tone="warning">{t('settings.dp.personal')}</Badge></p>
        {/if}
        <ul class="credits" aria-label={t('settings.dp.credits', { name: nameOf(p) })}>
          {#each p.credits as c, n (n)}
            <li>
              {t('charts.dp.credit', { what: c.what, licence: c.licence, author: c.author, use: c.use })}
              {#if c.source}<span class="source">{t('charts.dp.source', { source: c.source })}</span>{/if}
            </li>
          {/each}
        </ul>
        {#each p.kinds as k (k.kind)}
          <label class="check">
            <input
              type="checkbox"
              checked={chosen.includes(k.kind)}
              disabled={save.busy}
              onchange={(e) => toggle(k.kind, e.currentTarget)}
            />
            <span>{diagramNameText(k.label, i18n.locale) ?? k.kind}</span>
          </label>
        {/each}
      </fieldset>
    {/each}
    {#if missing.length > 0}
      <fieldset class="group">
        <legend id="chart-diagrams-missing" data-index>{t('settings.dp.missing')}</legend>
        {#each missing as kind (kind)}
          <label class="check">
            <input type="checkbox" checked disabled={save.busy} onchange={(e) => toggle(kind, e.currentTarget)} />
            <span><code>{kind}</code></span>
          </label>
        {/each}
        <p class="notice" role="note">{t('settings.dp.missingNote')}</p>
      </fieldset>
    {/if}
  {/if}
</SettingsSection>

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
  p {
    margin: 0;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-4);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .credits {
    margin: 0;
    padding-inline-start: var(--sp-5);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .source {
    display: block;
    color: var(--c-ink-muted);
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
    min-width: 0;
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
  }
  .notice {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
</style>
