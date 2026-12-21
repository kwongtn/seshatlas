<script lang="ts">
  import { untrack } from 'svelte';
  import { isAdmin, logOutWithNotice } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import PeopleLink from '#lib/people/PeopleLink.svelte';
  import ComputeSection from '#lib/rectify/settings/ComputeSection.svelte';
  import AccountSection from '#lib/settings/AccountSection.svelte';
  import BackupsSection from '#lib/settings/BackupsSection.svelte';
  import CardLanguageSection from '#lib/settings/CardLanguageSection.svelte';
  import ChartsSection from '#lib/settings/ChartsSection.svelte';
  import ContextSection from '#lib/settings/ContextSection.svelte';
  import DefaultsSection from '#lib/settings/DefaultsSection.svelte';
  import EntityRedactionSection from '#lib/settings/EntityRedactionSection.svelte';
  import HelpSection from '#lib/settings/HelpSection.svelte';
  import IChingSection from '#lib/settings/IChingSection.svelte';
  import IcsSection from '#lib/settings/IcsSection.svelte';
  import MirrorSection from '#lib/settings/MirrorSection.svelte';
  import PassphraseSection from '#lib/settings/PassphraseSection.svelte';
  import ProfessionalSection from '#lib/settings/ProfessionalSection.svelte';
  import ProfileSection from '#lib/settings/ProfileSection.svelte';
  import RedactionOptionsSection from '#lib/settings/RedactionOptionsSection.svelte';
  import SavedFiltersSection from '#lib/settings/SavedFiltersSection.svelte';
  import SessionsSection from '#lib/settings/SessionsSection.svelte';
  import SettingsSection from '#lib/settings/SettingsSection.svelte';
  import StorageSection from '#lib/settings/StorageSection.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { resolve } from '$app/paths';

  // What only an administrator runs (instance storage, backups and the mirror); the server refuses a member with ADMIN_ONLY, this hides it (MU.3).
  const ADMIN_SECTIONS = new Set(['storage', 'mirror', 'backups', 'nightly']);

  // untrack: load() reads settings.current, and a save must not re-run this (it would remount every section).
  const loaded = resource(() => untrack(() => settings.load()));

  const toc = $derived([
    { id: 'profile', label: t('settings.profile.title') },
    { id: 'languages', label: t('settings.cardLang.title') },
    { id: 'help', label: t('settings.help.title') },
    { id: 'defaults', label: t('settings.defaults.title') },
    { id: 'iching', label: t('settings.iching.title') },
    { id: 'privacy', label: t('settings.privacy.title') },
    { id: 'people-exports', label: t('settings.entityRedaction.title') },
    { id: 'context', label: t('settings.context.title') },
    { id: 'charts', label: t('charts.set.title') },
    { id: 'chart-appearance', label: t('charts.style.title') },
    { id: 'chart-diagrams', label: t('settings.dp.title') },
    { id: 'filters', label: t('settings.filters.title') },
    { id: 'packs', label: t('settings.packs.title') },
    { id: 'compute', label: t('rectify.compute.title') },
    { id: 'calendar', label: t('settings.ics.title') },
    { id: 'apps', label: t('settings.apps.title') },
    { id: 'passphrase', label: t('settings.passphrase.title') },
    { id: 'sessions', label: t('ops.sessions.title') },
    { id: 'storage', label: t('ops.storage.title') },
    { id: 'mirror', label: t('settings.mirror.title') },
    { id: 'backups', label: t('ops.backups.title') },
    { id: 'nightly', label: t('ops.nightly.title') },
    { id: 'professional', label: t('professionalSettings.title') },
    { id: 'trash', label: t('settings.trash.title') },
    { id: 'more', label: t('settings.more.title') },
  ]);

  // Scroll-spy for the index: the section at the top of the screen is current. The page scrolls past its end (.sections),
  // so the last section can get to the top too. The chart sections mount after this page, so a MutationObserver adds them.
  // The current section opens in the index and lists its groups (ADR-0137): the elements marked `data-index` that have an id, a
  // fieldset's legend or an h3. The group being read is the last one that has reached the line where an anchor lands.
  type Group = { id: string; label: string };
  let active = $state('');
  let activeGroup = $state('');
  let groups = $state.raw<Record<string, Group[]>>({});
  let seen = '';
  let sectionsEl = $state<HTMLElement>();
  let navEl = $state<HTMLElement>();

  function scan() {
    const next: Record<string, Group[]> = {};
    for (const s of toc) {
      const found = [
        ...(document.getElementById(s.id)?.querySelectorAll<HTMLElement>('[data-index][id]') ?? []),
      ]
        .map((el) => ({ id: el.id, label: el.textContent?.trim() ?? '' }))
        .filter((g) => g.label);
      if (found.length) next[s.id] = found;
    }
    const now = JSON.stringify(next);
    if (now !== seen) {
      seen = now;
      groups = next;
    }
  }

  function spyGroup() {
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    let hit = '';
    for (const g of groups[active] ?? []) {
      const el = document.getElementById(g.id);
      const landing = pad + (el ? parseFloat(getComputedStyle(el).scrollMarginTop) || 0 : 0);
      if (el && el.getBoundingClientRect().top <= landing + 1) hit = g.id;
    }
    activeGroup = hit;
  }
  $effect(spyGroup); // again when the open section or its groups change; on scroll it is run by <svelte:window>

  // The index is taller than the window once groups are open, so it scrolls on its own: keep the open section, and the current link, in view.
  // A list opens and closes by height over a moment, so this runs again when that transition ends, with the height it ended on.
  function follow() {
    const nav = navEl;
    if (!nav?.clientHeight) return;
    const show = (el: HTMLElement | null) => {
      if (!el) return;
      const bottom = el.offsetTop + el.offsetHeight;
      if (el.offsetTop < nav.scrollTop) nav.scrollTop = el.offsetTop;
      else if (bottom > nav.scrollTop + nav.clientHeight) nav.scrollTop = bottom - nav.clientHeight;
    };
    const open = nav.querySelector<HTMLElement>('li.open');
    show(open && open.offsetHeight <= nav.clientHeight ? open : null);
    show(nav.querySelector<HTMLElement>('a[aria-current="true"]'));
  }
  $effect(() => {
    void [active, activeGroup, groups];
    follow();
  });

  $effect(() => {
    if (!sectionsEl || typeof IntersectionObserver === 'undefined') return;
    const els = new Map<string, HTMLElement>();
    const visible = new Set<Element>();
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
        const hit = toc.find((s) => {
          const el = els.get(s.id);
          return el !== undefined && visible.has(el);
        });
        active = hit?.id ?? active;
      },
      { rootMargin: `-${pad + margin}px 0px -60% 0px` },
    );
    const watch = () => {
      for (const s of toc) {
        const el = document.getElementById(s.id);
        if (el && el !== els.get(s.id)) {
          els.set(s.id, el);
          band.observe(el);
        }
      }
      scan();
    };
    watch();
    // characterData: a language change rewrites the labels of the groups in place.
    const mo = new MutationObserver(watch);
    mo.observe(sectionsEl, { childList: true, subtree: true, characterData: true });
    return () => {
      mo.disconnect();
      band.disconnect();
    };
  });
</script>

<svelte:window onscroll={spyGroup} />

<Page title={t('settings.title')} lead={t('settings.lead')} width="wider">
  {#if loaded.loading}
    <Skeleton lines={10} />
  {:else if loaded.error}
    <ErrorState error={loaded.error} onretry={loaded.retry} />
  {:else}
    <div class="layout">
      <nav class="toc" aria-label={t('settings.nav')} bind:this={navEl} ontransitionend={follow}>
        <ul>
          {#each toc.filter((s) => isAdmin() || !ADMIN_SECTIONS.has(s.id)) as s (s.id)}
            {@const open = active === s.id}
            {@const list = groups[s.id]}
            <li class:open>
              <!-- One current link at a time: the group being read, else the section. -->
              <a
                href="#{s.id}"
                aria-current={open && !activeGroup ? 'true' : undefined}
                onclick={() => {
                  active = s.id;
                  activeGroup = '';
                }}>{s.label}</a
              >
              <!-- Always in the page, folded to no height until its section is current (see .fold). -->
              {#if list}
                <div class="fold">
                  <ul class="groups">
                    {#each list as g (g.id)}
                      <li>
                        <a href="#{g.id}" aria-current={activeGroup === g.id ? 'true' : undefined} onclick={() => (activeGroup = g.id)}>{g.label}</a>
                      </li>
                    {/each}
                  </ul>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </nav>
      <div class="sections" bind:this={sectionsEl}>
        <ProfileSection />
        <CardLanguageSection />
        <HelpSection />
        <DefaultsSection />
        <IChingSection />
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
        <ComputeSection />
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
        <PeopleLink />
        <AccountSection />
        {#if isAdmin()}
          <StorageSection />
          <MirrorSection />
          <BackupsSection />
        {/if}
        <ProfessionalSection />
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
            <Button href={resolve('/learn')} icon="dial">{t('nav.learn')}</Button>
            <Button href={resolve('/rectify')} icon="history">{t('nav.rectify')}</Button>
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
    /* Three quarters of the second width (26rem), i.e. 1.5 times the first (13rem); never more than 30% of the page, so on a laptop
       the sections keep their room. */
    .layout {
      grid-template-columns: min(19.5rem, 30%) minmax(0, 1fr);
      align-items: start;
    }
    .toc {
      display: block;
      position: sticky;
      top: var(--sp-6);
      scroll-behavior: smooth; /* the index follows the page without a jump (base.css turns it off for reduced motion) */
      /* Taller than the window (23 links, more with a section open): it scrolls on its own, and the script keeps the current link in view. */
      max-height: calc(100dvh - 2 * var(--sp-6));
      overflow-y: auto;
    }
    /* Scroll past the end, like a code editor: scrolled to the bottom, the last section's heading sits at the anchor landing line
       (4rem: scroll-padding-top plus scroll-margin-top). shortcut: 14rem assumes the app shell's 3rem bottom padding and a last
       section about 8.5rem tall (measured at 1280 and 1440 wide); a much shorter last section leaves the index on the one above. */
    .sections {
      padding-block-end: calc(100dvh - 14rem);
      /* Titles stay at the top while their section scrolls: the section's title row, then the title of the group being read under it.
         --section-bar and --group-bar are the heights of the two rows; every offset below comes from them. */
      --section-title-position: sticky;
      --section-bar: 3rem;
      --section-bar-line: 1px solid var(--c-line);
      --section-bar-gap: var(--sp-2);
      --group-bar: 2.5rem;
    }
    /* A group title: a legend taken out of the fieldset's own legend slot (a rendered legend cannot stick; Defaults and Professional
       already float theirs) or an h3. It lands, and sticks, right under the section's title row: scroll-padding-top plus this margin. */
    .sections :global(legend[data-index]),
    .sections :global(h3[data-index]) {
      position: sticky;
      top: var(--section-bar);
      z-index: 1;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      width: 100%;
      min-height: var(--group-bar);
      margin: 0;
      padding: 0;
      background: var(--c-paper-raised);
      scroll-margin-top: calc(var(--section-bar) - var(--sp-6));
    }
    .sections :global(legend[data-index]) {
      float: left;
    }
    /* A focused control that the browser scrolls into view must not stop under the two rows (WCAG 2.4.11): it lands below them. */
    .sections :global(:is(input, select, textarea, button, a[href], summary, [tabindex='0'])) {
      scroll-margin-top: calc(var(--section-bar) + var(--group-bar) - var(--sp-6));
    }
  }
  .toc ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .toc > ul {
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
    /* A group named after an imported pack can be one long word; the index must not get a sideways scrollbar. */
    overflow-wrap: anywhere;
  }
  /* The index scrolls, so a ring drawn outside a link would be clipped at its edges. */
  .toc a:focus-visible {
    outline-offset: -2px;
  }
  .toc a:hover {
    color: var(--c-ink);
    border-inline-start-color: var(--c-line-strong);
  }
  .toc li.open > a,
  .toc a[aria-current='true'] {
    color: var(--c-ink);
  }
  .toc a[aria-current='true'] {
    border-inline-start-color: var(--c-accent);
  }
  /* A section's groups open and close by height: a one-row grid goes from 0fr to 1fr. Folded, the list is also visibility: hidden (switched
     after the fold, and at once on opening), so its links are out of the tab order and the accessibility tree. base.css shortens every
     transition under prefers-reduced-motion. */
  .fold {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
    transition:
      grid-template-rows 0.25s ease,
      visibility 0s linear 0.25s;
  }
  .open > .fold {
    grid-template-rows: 1fr;
    visibility: visible;
    transition:
      grid-template-rows 0.25s ease,
      visibility 0s;
  }
  .toc .groups {
    min-height: 0;
    overflow: hidden;
    margin-inline-start: -1px; /* the links' own -1px would stick out of the clip and lose a pixel of the accent edge */
  }
  .toc .groups a {
    min-height: 2rem;
    margin-inline-start: 0;
    padding-block: var(--sp-1);
    padding-inline-start: var(--sp-5);
    font-size: var(--fs-sm);
  }
</style>
