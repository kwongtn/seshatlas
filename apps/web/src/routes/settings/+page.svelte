<script lang="ts">
  import { untrack } from 'svelte';
  import { logOutWithNotice } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import BackupsSection from '#lib/settings/BackupsSection.svelte';
  import CardLanguageSection from '#lib/settings/CardLanguageSection.svelte';
  import ChartsSection from '#lib/settings/ChartsSection.svelte';
  import ContextSection from '#lib/settings/ContextSection.svelte';
  import DefaultsSection from '#lib/settings/DefaultsSection.svelte';
  import EntityRedactionSection from '#lib/settings/EntityRedactionSection.svelte';
  import HelpSection from '#lib/settings/HelpSection.svelte';
  import IcsSection from '#lib/settings/IcsSection.svelte';
  import MirrorSection from '#lib/settings/MirrorSection.svelte';
  import PassphraseSection from '#lib/settings/PassphraseSection.svelte';
  import ProfileSection from '#lib/settings/ProfileSection.svelte';
  import RedactionOptionsSection from '#lib/settings/RedactionOptionsSection.svelte';
  import SavedFiltersSection from '#lib/settings/SavedFiltersSection.svelte';
  import SessionsSection from '#lib/settings/SessionsSection.svelte';
  import SettingsSection from '#lib/settings/SettingsSection.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { resolve } from '$app/paths';

  // untrack: load() reads settings.current, and a save must not re-run this (it would remount every section).
  const loaded = resource(() => untrack(() => settings.load()));

  const toc = $derived([
    { id: 'profile', label: t('settings.profile.title') },
    { id: 'languages', label: t('settings.cardLang.title') },
    { id: 'help', label: t('settings.help.title') },
    { id: 'defaults', label: t('settings.defaults.title') },
    { id: 'privacy', label: t('settings.privacy.title') },
    { id: 'people-exports', label: t('settings.entityRedaction.title') },
    { id: 'context', label: t('settings.context.title') },
    { id: 'charts', label: t('charts.set.title') },
    { id: 'chart-appearance', label: t('charts.style.title') },
    { id: 'filters', label: t('settings.filters.title') },
    { id: 'packs', label: t('settings.packs.title') },
    { id: 'calendar', label: t('settings.ics.title') },
    { id: 'apps', label: t('settings.apps.title') },
    { id: 'passphrase', label: t('settings.passphrase.title') },
    { id: 'sessions', label: t('ops.sessions.title') },
    { id: 'mirror', label: t('settings.mirror.title') },
    { id: 'backups', label: t('ops.backups.title') },
    { id: 'nightly', label: t('ops.nightly.title') },
    { id: 'trash', label: t('settings.trash.title') },
    { id: 'more', label: t('settings.more.title') },
  ]);

  // Scroll-spy for the index: the section at the top of the screen is current, and the last one at the bottom of the page.
  // The chart sections mount after this page, so a MutationObserver adds them as they appear.
  let active = $state('');
  let sectionsEl = $state<HTMLElement>();
  $effect(() => {
    if (!sectionsEl || typeof IntersectionObserver === 'undefined') return;
    const els = new Map<string, HTMLElement>();
    const visible = new Set<Element>();
    let atEnd = false;
    const pick = () => {
      const hit = toc.find((s) => {
        const el = els.get(s.id);
        return el !== undefined && visible.has(el);
      });
      active = atEnd ? (toc.at(-1)?.id ?? active) : (hit?.id ?? active);
    };
    // An anchor lands a section's top at scroll-padding-top plus its scroll-margin-top: the band starts there and ends at 60%.
    const sample = document.getElementById(toc[0]?.id ?? '');
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const margin = sample ? parseFloat(getComputedStyle(sample).scrollMarginTop) || 0 : 0;
    const band = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target);
          else visible.delete(e.target);
        }
        pick();
      },
      { rootMargin: `-${pad + margin}px 0px -60% 0px` },
    );
    // A short last section can never reach the band at the bottom of the page, so it counts once fully on screen.
    const end = new IntersectionObserver(
      (entries) => {
        atEnd = entries.some((e) => e.isIntersecting);
        pick();
      },
      { threshold: 1 },
    );
    const watch = () => {
      for (const s of toc) {
        const el = document.getElementById(s.id);
        if (el && el !== els.get(s.id)) {
          els.set(s.id, el);
          band.observe(el);
        }
      }
    };
    watch();
    const lastEl = els.get(toc.at(-1)?.id ?? '');
    if (lastEl) end.observe(lastEl);
    const mo = new MutationObserver(watch);
    mo.observe(sectionsEl, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      band.disconnect();
      end.disconnect();
    };
  });
</script>

<Page title={t('settings.title')} lead={t('settings.lead')} width="wide">
  {#if loaded.loading}
    <Skeleton lines={10} />
  {:else if loaded.error}
    <ErrorState error={loaded.error} onretry={loaded.retry} />
  {:else}
    <div class="layout">
      <nav class="toc" aria-label={t('settings.nav')}>
        <ul>
          {#each toc as s (s.id)}
            <li>
              <a href="#{s.id}" aria-current={active === s.id ? 'true' : undefined} onclick={() => (active = s.id)}>{s.label}</a>
            </li>
          {/each}
        </ul>
      </nav>
      <div class="sections" bind:this={sectionsEl}>
        <ProfileSection />
        <CardLanguageSection />
        <HelpSection />
        <DefaultsSection />
        <RedactionOptionsSection />
        <EntityRedactionSection />
        <ContextSection />
        <ChartsSection />
        <SavedFiltersSection />
        <SettingsSection id="packs" title={t('settings.packs.title')} lead={t('settings.packs.lead')}>
          <div class="cluster">
            <Button href={resolve('/settings/packs')} icon="library" iconEnd="chevron-right">{t('settings.packs.open')}</Button>
          </div>
        </SettingsSection>
        <IcsSection />
        <SettingsSection id="apps" title={t('settings.apps.title')} lead={t('settings.apps.lead')}>
          <div class="cluster">
            <Button href={resolve('/settings/apps')} icon="shield" iconEnd="chevron-right">{t('settings.apps.open')}</Button>
            <Button href={resolve('/settings/permissions')} icon="shield">{t('settings.apps.permissions')}</Button>
            <Button href={resolve('/pending')} icon="inbox">{t('settings.apps.pending')}</Button>
            <Button href={resolve('/settings/audit')} icon="history">{t('settings.apps.audit')}</Button>
          </div>
        </SettingsSection>
        <PassphraseSection />
        <SessionsSection />
        <MirrorSection />
        <BackupsSection />
        <SettingsSection id="trash" title={t('settings.trash.title')} lead={t('settings.trash.lead')}>
          <div class="cluster">
            <Button href={resolve('/settings/trash')} icon="trash" iconEnd="chevron-right">{t('settings.trash.open')}</Button>
          </div>
        </SettingsSection>
        <!-- On phones the sidebar (people, statistics, library, About, Log out) is hidden; Settings is where they live. -->
        <SettingsSection id="more" title={t('settings.more.title')}>
          <div class="cluster">
            <Button href={resolve('/entities')} icon="users">{t('nav.entities')}</Button>
            <Button href={resolve('/stats')} icon="chart">{t('nav.stats')}</Button>
            <Button href={resolve('/library')} icon="library">{t('nav.library')}</Button>
            <Button href={resolve('/about')} icon="info">{t('nav.about')}</Button>
            <Button icon="logout" onclick={logOutWithNotice}>{t('nav.logout')}</Button>
          </div>
        </SettingsSection>
      </div>
    </div>
  {/if}
</Page>

<style>
  .layout {
    display: grid;
    gap: var(--sp-5);
  }
  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    min-width: 0;
  }
  /* Phones get the sections stacked; the in-page index is for wide screens. */
  .toc {
    display: none;
  }
  @media (min-width: 64rem) {
    .layout {
      grid-template-columns: 13rem minmax(0, 1fr);
      align-items: start;
    }
    .toc {
      display: block;
      position: sticky;
      top: var(--sp-6);
    }
  }
  .toc ul {
    margin: 0;
    padding: 0;
    list-style: none;
    border-inline-start: 1px solid var(--c-line);
  }
  .toc a {
    display: flex;
    align-items: center;
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    margin-inline-start: -1px;
    border-inline-start: 2px solid transparent;
    color: var(--c-ink-muted);
    text-decoration: none;
  }
  .toc a:hover {
    color: var(--c-ink);
    border-inline-start-color: var(--c-line-strong);
  }
  .toc a[aria-current='true'] {
    color: var(--c-ink);
    border-inline-start-color: var(--c-accent);
  }
</style>
