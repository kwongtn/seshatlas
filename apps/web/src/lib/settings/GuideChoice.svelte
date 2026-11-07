<script lang="ts">
  // The guides of every scope and the choice among them (ADR-0045 for method packs, ADR-0081 here). One guide answers a scope first
  // (the person's choice, else the built-in); the built-in answers what the chosen one lacks, which the server handles. Choosing saves
  // `guide_packs.active` at once; "Use the built-in guide" clears the choice. Installing or updating a guide never changes it.
  import type { GuideSummary } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { beginner } from '../help/beginner.svelte.js';
  import { guides } from '../help/guides.svelte.js';
  import Hint from '../help/Hint.svelte';
  import { scopeName } from '../help/scopes.js';
  import { compareText, i18n, t } from '../i18n/index.svelte.js';
  import { languageName } from '../llm/labels.js';
  import { settings } from '../settings.svelte.js';
  import { sectionSave } from './save.svelte.js';

  let { refresh = 0 }: { refresh?: number } = $props();

  const list = resource(async (signal) => {
    await settings.load();
    return call('GET /api/guides', { signal });
  });
  let seen = untrack(() => refresh);
  $effect(() => {
    if (refresh === seen) return;
    seen = refresh;
    list.retry();
  });
  const save = sectionSave();
  let choosing = $state<string | null>(null);

  const groups = $derived(
    (list.data?.scopes ?? []).map((scope) => ({
      scope,
      items: (list.data?.items ?? [])
        .filter((g) => g.scope === scope)
        .sort((a, b) => compareText(a.name, b.name) || compareText(a.id, b.id)),
    })),
  );
  const rowId = (g: GuideSummary) => `guide-pack-${g.id.replace(/[^a-z0-9-]/g, '-')}`;

  // One real (i) so the person sees what the words of a guide look like: the first term of the first scope that has any, in the
  // file's order (nothing is picked, and one (i) keeps the page inside the density budget). Only with Beginner mode on, where a Hint draws.
  let sample = $state<{ id: string; name: string }>();
  $effect(() => {
    if (!beginner.on) return;
    void guides.stamp;
    const locale = i18n.locale;
    const scopes = groups.map((g) => g.scope);
    void (async () => {
      for (const scope of scopes) {
        await guides.loadScope(scope, locale);
        const terms = guides.view(scope, locale)?.terms ?? {};
        const id = Object.keys(terms)[0];
        if (id) {
          sample = { id, name: terms[id]?.term ?? id };
          return;
        }
      }
      sample = undefined;
    })().catch(() => {});
  });

  async function choose(g: GuideSummary) {
    choosing = g.id;
    // The built-in guide is the default of its scope: choosing it clears the choice instead of pinning it.
    const active = { ...settings.current?.guide_packs?.active };
    if (g.builtin) delete active[g.scope];
    else active[g.scope] = g.id;
    const scope = scopeName(g.scope);
    const ok = await save.save(
      { guide_packs: { active } },
      {
        toast: g.builtin
          ? t('settings.packs.guides.reset', { scope })
          : t('settings.packs.guides.saved', { name: g.name, scope }),
      },
    );
    choosing = null;
    if (!ok) return;
    guides.invalidate();
    list.set(await call('GET /api/guides'));
    await tick();
    document.getElementById(rowId(g))?.focus(); // the button is gone: land on the row that now answers
  }
</script>

{#if save.error}<ErrorState error={save.error} compact />{/if}
{#if list.loading && !list.data}
  <Skeleton lines={4} />
{:else if list.error && !list.data}
  <ErrorState error={list.error} onretry={list.retry} compact />
{:else if !list.data?.items.length}
  <EmptyState compact icon="library" title={t('settings.packs.guides.emptyTitle')} body={t('settings.packs.guides.emptyBody')} />
{:else}
  {#if beginner.on && sample}
    <p class="note try">{t('settings.packs.guides.try')} <span>{sample.name}</span> <Hint term={sample.id} /></p>
  {/if}
  {#each groups as group (group.scope)}
    <div class="group">
      <h3>{scopeName(group.scope)}</h3>
      <ul>
        {#each group.items as g (g.id)}
          <li>
            <div class="head">
              <h4 id={rowId(g)} class="name serif" tabindex="-1">{g.name}</h4>
              <code>{g.id}</code>
              <code>{g.version}</code>
              <span class="badges">
                <Badge>{t(`settings.packs.source.${g.source}`)}</Badge>
                {#if g.active}<Badge tone="success" icon="check">{t('settings.packs.guides.active')}</Badge>{/if}
                {#if !g.enabled}<Badge>{t('settings.packs.disabled')}</Badge>{/if}
              </span>
            </div>
            <p class="meta">
              <span>{t('settings.packs.guides.counts', { terms: g.counts.terms, entries: g.counts.entries })}</span>
              <span>{t('settings.packs.methods.languages', { list: g.locales.map(languageName).join(', ') })}</span>
              <span>{t('settings.packs.methods.licence', { spdx: g.license_spdx })}</span>
            </p>
            {#if g.review.draft || g.review.reviewed}
              <p class="meta">
                <Badge tone={g.review.draft ? 'warning' : 'success'} icon={g.review.draft ? 'eye' : 'check'}>
                  {t('settings.packs.guides.review', { reviewed: g.review.reviewed, draft: g.review.draft })}
                </Badge>
              </p>
            {/if}
            {#if !g.active}
              <Button
                size="sm"
                loading={choosing === g.id}
                aria-label={g.builtin
                  ? t('settings.packs.guides.useBuiltinLabel', { scope: scopeName(g.scope) })
                  : t('settings.packs.guides.useLabel', { name: g.name })}
                onclick={() => choose(g)}
              >
                {g.builtin ? t('settings.packs.guides.useBuiltin') : t('settings.packs.guides.use')}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
  <p class="note">{t('settings.packs.guides.draftNote')}</p>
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
    align-items: center;
    gap: 0 var(--sp-4);
    order: 3;
  }
  .note {
    margin: var(--sp-4) 0 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .try {
    margin: 0 0 var(--sp-3);
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
</style>
