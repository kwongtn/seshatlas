<script lang="ts">
  // Method packs (ADR-0045): several packs can serve one method (adapter); the person picks the one new
  // readings use. Saved readings keep the pack they were saved with, so choosing changes nothing recorded.
  import type { MethodSummary } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { compareText, t } from '../i18n/index.svelte.js';
  import { languageName } from '../llm/labels.js';
  import { loadMethods } from '../methods/api.js';
  import { settings } from '../settings.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { sectionSave } from './save.svelte.js';

  // Bump `refresh` after a pack was installed on the same page: the list is read again.
  let { refresh = 0 }: { refresh?: number } = $props();

  // Settings are needed for the whole-document save; a failed method list is simply empty (no section).
  const list = resource(async (signal) => {
    await settings.load();
    return loadMethods(signal);
  });
  let seen = untrack(() => refresh);
  $effect(() => {
    if (refresh === seen) return;
    seen = refresh;
    list.retry();
  });
  const save = sectionSave();
  let choosing = $state<string | null>(null);

  const groups = $derived.by(() => {
    const by = new Map<string, MethodSummary[]>();
    for (const m of list.data ?? []) by.set(m.adapter, [...(by.get(m.adapter) ?? []), m]);
    return [...by]
      .sort(([a], [b]) => compareText(a, b))
      .map(([adapter, items]) => {
        const sorted = [...items].sort(
          (a, b) => compareText(a.name, b.name) || compareText(a.id, b.id),
        );
        const builtin = sorted.find((m) => m.default) ?? sorted[0];
        // The heading is the built-in's name ("I Ching"); `inUse` is what new readings use.
        return {
          adapter,
          title:
            adapter === 'chart-style'
              ? t('charts.style.title')
              : adapter === 'chart-diagram'
                ? t('settings.dp.title')
                : adapter === 'rules'
                  ? t('settings.packs.methods.rulesTitle')
                  : (builtin?.name ?? adapter),
          items: sorted,
          inUse: sorted.find((m) => m.active) ?? builtin,
        };
      });
  });

  const CHART_ADAPTERS = ['ziwei', 'bazi', 'western-astrology'];
  // Not an active method of an adapter: a style is chosen for each family and a diagram pack's pictures are ticked one by one (Settings > Charts), so no "Use this one". Every rules pack runs (SPEC §6.6), so there is nothing to choose there either.
  const CHOSEN_ELSEWHERE = ['chart-style', 'chart-diagram', 'rules'];
  const rowId = (m: MethodSummary) => `method-pack-${m.id}`;

  async function choose(adapter: string, m: MethodSummary) {
    choosing = m.id;
    const active = { ...settings.current?.method_packs?.active, [adapter]: m.id };
    const ok = await save.save(
      { method_packs: { active } },
      { toast: t('settings.packs.methods.saved', { name: m.name }) },
    );
    choosing = null;
    if (!ok) return;
    const fresh = await loadMethods();
    if (fresh.length) list.set(fresh);
    await tick();
    document.getElementById(rowId(m))?.focus(); // the button is gone: land on the row that is now in use
  }
</script>

{#if list.data?.length}
  <SettingsSection id="methods" title={t('settings.packs.methods.title')} lead={t('settings.packs.methods.note')}>
    {#if save.error}<ErrorState error={save.error} compact />{/if}
    {#each groups as g (g.adapter)}
      <div class="group">
        <h3>{g.title}</h3>
        <ul>
          {#each g.items as m (m.id)}
            {@const inUse = m.id === g.inUse?.id}
            <li>
              <div class="head">
                <h4 id={rowId(m)} class="name serif" tabindex="-1">{m.name}</h4>
                <code>{m.version}</code>
                <span class="badges">
                  <Badge>{t(`settings.packs.source.${m.source}`)}</Badge>
                  {#if inUse && !CHOSEN_ELSEWHERE.includes(g.adapter)}<Badge tone="success" icon="check">{t('settings.packs.methods.active')}</Badge>{/if}
                </span>
              </div>
              {#if m.license_spdx || m.locales?.length || m.schools?.length || m.presets?.length}
                <p class="meta">
                  {#if m.license_spdx}<span>{t('settings.packs.methods.licence', { spdx: m.license_spdx })}</span>{/if}
                  {#if m.locales?.length}<span>{t('settings.packs.methods.languages', { list: m.locales.map(languageName).join(', ') })}</span>{/if}
                  {#if m.schools?.length}<span>{t('settings.packs.methods.schools', { list: m.schools.map((x) => x.name).join(', ') })}</span>{/if}
                  {#if m.presets?.length}<span>{t('settings.packs.methods.presets', { list: m.presets.map((x) => x.name).join(', ') })}</span>{/if}
                </p>
              {/if}
              {#if !inUse && !CHOSEN_ELSEWHERE.includes(g.adapter)}
                <Button
                  size="sm"
                  loading={choosing === m.id}
                  aria-label={t('settings.packs.methods.useLabel', { name: m.name })}
                  onclick={() => choose(g.adapter, m)}
                >
                  {t('settings.packs.methods.use')}
                </Button>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/each}
    {#if groups.some((g) => CHART_ADAPTERS.includes(g.adapter))}<p class="note">{t('settings.packs.methods.chartNote')}</p>{/if}
    {#if groups.some((g) => g.adapter === 'chart-style')}<p class="note">{t('charts.style.packsNote')}</p>{/if}
    {#if groups.some((g) => g.adapter === 'chart-diagram')}<p class="note">{t('settings.dp.chosenNote')}</p>{/if}
    {#if groups.some((g) => g.adapter === 'rules')}<p class="note">{t('settings.packs.methods.rulesNote')}</p>{/if}
  </SettingsSection>
{/if}

<style>
  .group + .group {
    margin-top: var(--sp-4);
  }
  h3 {
    margin-bottom: var(--sp-2);
    font-size: var(--fs-md);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
  }
  li + li {
    border-top: 1px solid var(--c-line);
  }
  .head {
    display: flex;
    flex: 1 1 14rem;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
  }
  h4 {
    margin: 0;
    font-size: var(--fs-base);
    font-weight: var(--fw-medium);
  }
  h4:focus-visible {
    outline-offset: 2px;
  }
  code,
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  code {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
  .meta {
    flex-basis: 100%;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-4);
    order: 3;
  }
.note {
    margin: var(--sp-4) 0 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  /* A badge is one line until it cannot be: "In use for new readings" at 200% text is wider than a phone's row (WCAG 1.4.4, 1.4.10). */
  .badges :global(.badge) {
    white-space: normal;
  }
</style>
