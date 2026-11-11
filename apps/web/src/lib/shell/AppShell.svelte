<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { logOutWithNotice, session } from '../api/client.svelte.js';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import IconButton from '../components/IconButton.svelte';
  import Segmented from '../components/Segmented.svelte';
  import { errorMessage } from '../errors.js';
  import { beginner } from '../help/beginner.svelte.js';
  import { i18n, t, type UiLocale } from '../i18n/index.svelte.js';
  import { network } from '../online.svelte.js';
  import { saveSettings } from '../settings/save.svelte.js';
  import { type ThemeChoice, theme } from '../theme.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import Brand from './Brand.svelte';

  let { children }: { children: Snippet } = $props();

  const path = $derived(page.url.pathname);

  // Something waits for the person: text proposed by apps, or an app asking for more access. With only the
  // second, the link goes straight to the requests.
  const waiting = $derived(
    session.pendingCount > 0 || session.requestCount > 0 || path.startsWith('/pending'),
  );
  const pendingHref = $derived(
    session.pendingCount === 0 && session.requestCount > 0
      ? `${resolve('/pending')}?tab=requests`
      : resolve('/pending'),
  );
  const pendingLabel = $derived.by(() => {
    const count = session.pendingCount;
    const requests = session.requestCount;
    if (count && requests) return t('nav.pendingBoth', { count, requests });
    if (requests) return t('nav.pendingAsking', { requests });
    return count ? t('nav.pendingWith', { count }) : t('nav.pending');
  });

  type Item = {
    href: string;
    label: string;
    icon: IconName;
    match: (p: string) => boolean;
    /** A count on the item (the pending queue). */
    badge?: number;
    /** Apps asking for more access, shown next to the count (M4.1). */
    ask?: number;
  };
  const items = $derived<Item[]>([
    { href: resolve('/'), label: t('nav.home'), icon: 'home', match: (p) => p === '/' },
    {
      href: resolve('/timeline'),
      label: t('nav.timeline'),
      icon: 'list',
      match: (p) =>
        p.startsWith('/timeline') || (p.startsWith('/readings/') && p !== '/readings/new'),
    },
    {
      href: resolve('/search'),
      label: t('nav.search'),
      icon: 'search',
      match: (p) => p.startsWith('/search'),
    },
    {
      href: resolve('/loops'),
      label: t('nav.loops'),
      icon: 'loop',
      match: (p) => p.startsWith('/loops'),
    },
    // Only while something waits (or you are there): people who never connect an app never see it.
    ...(waiting
      ? [
          {
            href: pendingHref,
            label: t('nav.pending'),
            icon: 'inbox' as const,
            match: (p: string) => p.startsWith('/pending'),
            badge: session.pendingCount,
            ask: session.requestCount,
          },
        ]
      : []),
    {
      href: resolve('/entities'),
      label: t('nav.entities'),
      icon: 'users',
      match: (p) => p.startsWith('/entities'),
    },
    {
      href: resolve('/stats'),
      label: t('nav.stats'),
      icon: 'chart',
      match: (p) => p.startsWith('/stats'),
    },
    {
      href: resolve('/library'),
      label: t('nav.library'),
      icon: 'library',
      match: (p) => p.startsWith('/library') || p.startsWith('/cards'),
    },
    {
      href: resolve('/learn'),
      label: t('nav.learn'),
      icon: 'dial',
      match: (p) => p.startsWith('/learn'),
    },
    {
      href: resolve('/rectify'),
      label: t('nav.rectify'),
      icon: 'history',
      match: (p) => p.startsWith('/rectify'),
    },
    {
      href: resolve('/settings'),
      label: t('nav.settings'),
      icon: 'sliders',
      match: (p) => p.startsWith('/settings'),
    },
  ]);
  const mobile = $derived(
    items.filter((i) => ['home', 'list', 'loop', 'sliders'].includes(i.icon)),
  );

  // The queue is filled by programs, so its count is fetched again on each page and when the tab is shown.
  let firstPath = true;
  $effect(() => {
    void path;
    if (firstPath) firstPath = false;
    else void session.refreshPending();
  });

  const NEXT: Record<ThemeChoice, ThemeChoice> = { auto: 'light', light: 'dark', dark: 'auto' };
  const themeIcon = $derived<IconName>(
    theme.choice === 'auto' ? 'auto' : theme.choice === 'light' ? 'sun' : 'moon',
  );
  const themeLabel = $derived(`${t('theme.label')}: ${t(`theme.${theme.choice}`)}`);

  // shortcut: three fixed options, revisit (a menu or select) when more UI languages are added
  const languages = $derived<{ value: UiLocale; label: string }[]>([
    { value: 'en', label: t('locale.en') },
    { value: 'zh-CN', label: t('locale.zh-CN') },
    { value: 'zh-TW', label: t('locale.zh-TW') },
  ]);
  // The /settings language control's setter (ProfileSection): the same setting, saved the same way. Traditional
  // arrives after a moment, so the shown choice follows i18n.locale and is put back by hand when a save fails.
  let lang = $state<UiLocale>(i18n.locale as UiLocale);
  $effect(() => {
    lang = i18n.locale as UiLocale;
  });
  async function chooseLanguage(next: UiLocale) {
    const previous = i18n.locale as UiLocale;
    i18n.locale = next;
    try {
      await saveSettings({ ui_locale: next });
    } catch (e) {
      lang = previous;
      i18n.locale = previous;
      toasts.show(errorMessage(e), { tone: 'error' });
    }
  }
</script>

{#snippet badge(item: Item)}
  {#if item.badge || item.ask}
    <span class="marks" aria-hidden="true">
      {#if item.badge}<span class="count">{item.badge}</span>{/if}
      {#if item.ask}<span class="count ask"><Icon name="shield" size={12} strokeWidth={2} />{item.ask}</span>{/if}
    </span>
  {/if}
  {#if item.badge}<span class="visually-hidden">{t('nav.pendingCount', { count: item.badge })}</span>{/if}
  {#if item.ask}<span class="visually-hidden">{t('nav.askCount', { requests: item.ask })}</span>{/if}
{/snippet}

<svelte:document onvisibilitychange={() => document.visibilityState === 'visible' && void session.refreshPending()} />

<a class="skip-link" href="#main">{t('app.skip')}</a>

<div class="shell">
  <aside class="sidebar">
    <a class="home" href={resolve('/')}><Brand /></a>
    <div class="actions">
      <a class="new" href={resolve('/readings/new')}><Icon name="plus" size={18} /> {t('nav.new')}</a>
      <a class="daily" href={resolve('/readings/new?kind=daily_draw')}><Icon name="sun" size={18} /> {t('nav.daily')}</a>
    </div>
    <nav aria-label={t('nav.label')}>
      <ul>
        {#each items as item (item.icon)}
          <li>
            <a href={item.href} aria-current={item.match(path) ? 'page' : undefined}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {@render badge(item)}
            </a>
          </li>
        {/each}
      </ul>
    </nav>
    <div class="foot">
      <a class="about" href={resolve('/about')} aria-current={path === '/about' ? 'page' : undefined}>
        <Icon name="info" size={18} /> {t('nav.about')}
      </a>
      <Segmented
        size="sm"
        label={t('locale.label')}
        hideLabel
        options={languages}
        bind:value={lang}
        onchange={chooseLanguage}
      />
      <div class="cluster">
        <IconButton icon="lightbulb" label={t('beginner.label')} pressed={beginner.on} onclick={() => beginner.set(!beginner.on)} />
        <IconButton icon={themeIcon} label={themeLabel} onclick={() => (theme.choice = NEXT[theme.choice])} />
        <IconButton icon="logout" label={t('nav.logout')} onclick={logOutWithNotice} />
      </div>
      {#if session.user}<p class="meta who">{session.user.name}</p>{/if}
    </div>
  </aside>

  <header class="topbar">
    <a class="home" href={resolve('/')}><Brand size={24} /></a>
    <div class="cluster">
      {#if waiting}
        <!-- The link is the icon, named by aria-label (which says the counts in words). The counts are drawn ON the icon, outside the
             link, so that the digits are not the link's visible label: two of them ("1" and "1") cannot be one contiguous run of its
             name (WCAG 2.5.3, axe label-content-name-mismatch), and a label that is only an icon has no visible text to match. -->
        <span class="pending">
          <a
            class="pending-link"
            href={pendingHref}
            aria-current={path.startsWith('/pending') ? 'page' : undefined}
            aria-label={pendingLabel}
          >
            <Icon name="inbox" size={20} />
          </a>
          {#if session.pendingCount > 0}<span class="count" aria-hidden="true">{session.pendingCount}</span>{/if}
          {#if session.requestCount > 0}
            <span class="count ask" aria-hidden="true"><Icon name="shield" size={12} strokeWidth={2} />{session.requestCount}</span>
          {/if}
        </span>
      {/if}
      <IconButton icon="search" label={t('nav.search')} href={resolve('/search')} />
      <IconButton icon="lightbulb" label={t('beginner.label')} pressed={beginner.on} onclick={() => beginner.set(!beginner.on)} />
      <IconButton icon={themeIcon} label={themeLabel} onclick={() => (theme.choice = NEXT[theme.choice])} />
    </div>
  </header>

  <div class="content">
    {#if !network.online}
      <p class="offline" role="status"><Icon name="alert" size={16} /> {t('offline.banner')}</p>
    {/if}
    <main id="main" tabindex="-1">
      {@render children()}
    </main>
  </div>

  <nav class="tabbar" aria-label={t('nav.label')}>
    {#each mobile.slice(0, 2) as item (item.icon)}
      <a href={item.href} aria-current={item.match(path) ? 'page' : undefined}>
        <Icon name={item.icon} /><span>{item.label}</span>
      </a>
    {/each}
    <a class="fab" href={resolve('/readings/new')} aria-current={path === '/readings/new' ? 'page' : undefined}>
      <span class="fab-icon"><Icon name="plus" size={22} /></span><span>{t('nav.new')}</span>
    </a>
    {#each mobile.slice(2) as item (item.icon)}
      <a href={item.href} aria-current={item.match(path) ? 'page' : undefined}>
        <Icon name={item.icon} /><span>{item.label}</span>
      </a>
    {/each}
  </nav>
</div>

<style>
  .shell {
    --sidebar: 15.5rem;
    --tabbar: 64px;
    min-height: 100dvh;
  }
  .sidebar {
    display: none;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: var(--z-nav);
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 56px;
    padding: 0 var(--sp-2) 0 var(--gutter);
    padding-top: env(safe-area-inset-top);
    background: color-mix(in srgb, var(--c-paper) 92%, transparent);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--c-line);
  }
  .home {
    text-decoration: none;
    border-radius: var(--r-md);
  }
  .count {
    display: inline-grid;
    place-items: center;
    min-width: 1.25rem;
    height: 1.25rem;
    padding: 0 0.35rem;
    border-radius: var(--r-pill);
    background: var(--c-accent);
    color: var(--c-on-accent);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    line-height: 1;
  }
  .pending {
    position: relative;
    display: inline-grid;
  }
  .pending-link {
    display: inline-grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    border-radius: var(--r-md);
    color: var(--c-ink-muted);
  }
  .pending-link:hover,
  .pending-link[aria-current='page'] {
    background: var(--c-paper-sunken);
    color: var(--c-ink);
  }
  .pending .count {
    position: absolute;
    top: 4px;
    inset-inline-end: 2px;
    pointer-events: none; /* a tap on the number is a tap on the link under it */
  }
  /* Next to the proposals' count, never instead of it: a second, differently coloured mark. */
  .marks {
    display: inline-flex;
    gap: var(--sp-1);
  }
  .count.ask {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.2rem;
    border: 1px solid var(--c-warning);
    background: var(--c-warning-soft);
    color: var(--c-warning);
  }
  .pending .count.ask {
    top: auto;
    bottom: 2px;
    inset-inline-end: 0;
  }
  .content {
    padding-bottom: calc(var(--tabbar) + env(safe-area-inset-bottom) + var(--sp-5));
  }
  main {
    outline: none;
  }
  .offline {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    margin: 0;
    padding: var(--sp-2) var(--gutter);
    background: var(--c-warning-soft);
    color: var(--c-ink);
    font-size: var(--fs-sm);
  }

  .tabbar {
    position: fixed;
    z-index: var(--z-nav);
    inset-inline: 0;
    bottom: 0;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    min-height: var(--tabbar);
    padding-bottom: env(safe-area-inset-bottom);
    background: color-mix(in srgb, var(--c-paper-raised) 94%, transparent);
    backdrop-filter: blur(10px);
    border-top: 1px solid var(--c-line);
  }
  .tabbar a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: var(--tabbar);
    color: var(--c-ink-muted);
    font-size: 0.6875rem;
    text-decoration: none;
    -webkit-tap-highlight-color: transparent;
  }
  .tabbar a[aria-current='page'] {
    color: var(--c-accent);
  }
  .tabbar span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tabbar a > :global(svg) {
    height: 32px;
  }
  .fab-icon {
    display: grid;
    place-items: center;
    width: 44px;
    height: 32px;
    border-radius: var(--r-pill);
    background: var(--c-accent);
    color: var(--c-on-accent);
  }

  @media (min-width: 64rem) {
    .shell {
      display: grid;
      grid-template-columns: var(--sidebar) 1fr;
    }
    .topbar,
    .tabbar {
      display: none;
    }
    .content {
      padding-bottom: var(--sp-7);
      min-width: 0;
    }
    .sidebar {
      position: sticky;
      top: 0;
      height: 100dvh;
      display: flex;
      flex-direction: column;
      gap: var(--sp-5);
      padding: var(--sp-5) var(--sp-3) var(--sp-4);
      border-inline-end: 1px solid var(--c-line);
      background: color-mix(in srgb, var(--c-paper-sunken) 45%, var(--c-paper));
      overflow-y: auto;
    }
    .sidebar .home {
      padding: 0 var(--sp-2);
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: var(--sp-2);
    }
    .actions a {
      display: flex;
      align-items: center;
      gap: var(--sp-2);
      min-height: var(--tap);
      padding: 0 var(--sp-3);
      border-radius: var(--r-md);
      text-decoration: none;
      font-weight: var(--fw-medium);
    }
    .new {
      background: var(--c-accent);
      color: var(--c-on-accent);
      box-shadow: var(--shadow-1);
    }
    .new:hover {
      background: var(--c-accent-strong);
      color: var(--c-on-accent);
    }
    .daily {
      border: 1px solid var(--c-line-strong);
      color: var(--c-ink);
      background: var(--c-paper-raised);
    }
    .daily:hover {
      color: var(--c-ink);
      border-color: var(--c-ink-muted);
    }
    nav ul {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    nav a,
    .about {
      display: flex;
      align-items: center;
      gap: var(--sp-3);
      min-height: 40px;
      padding: 0 var(--sp-3);
      border-radius: var(--r-md);
      color: var(--c-ink-muted);
      text-decoration: none;
    }
    nav a .marks {
      margin-inline-start: auto;
    }
    nav a:hover,
    .about:hover {
      background: var(--c-paper-sunken);
      color: var(--c-ink);
    }
    nav a[aria-current='page'],
    .about[aria-current='page'] {
      background: var(--c-paper-raised);
      color: var(--c-ink);
      box-shadow: var(--shadow-1);
    }
    .foot {
      margin-top: auto;
      display: flex;
      flex-direction: column;
      gap: var(--sp-2);
    }
    .foot :global(.seg label) {
      padding: 0 var(--sp-2);
    }
    .who {
      padding: 0 var(--sp-3);
    }
  }
</style>
