<script lang="ts">
  // What every step of a case shares: the way back, the name of the case, the quiet "Saved" status, the four steps, the run panel
  // (estimate, warning, progress) and the note on what a result is and is not. It owns the two stores of the case and puts them in
  // context: the case store (U0a: the answers and settings, autosaved) and the run store (U0b: estimate, run, result). The step itself
  // is below, with its own h1.
  import { onDestroy, type Snippet, untrack } from 'svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { apiCaseClient, CaseStore, provideCaseStore } from '#lib/rectify/case/store.svelte.js';
  import RunPanel from '#lib/rectify/run/RunPanel.svelte';
  import { provideRunStore, RunStore } from '#lib/rectify/run/run.svelte.js';
  import CaveatNote from '#lib/rectify/shared/CaveatNote.svelte';
  import SavedStatus from '#lib/rectify/shared/SavedStatus.svelte';
  import { beforeNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { rememberScreen, SCREENS, screenOf } from './screen.js';

  let { id, children }: { id: string; children: Snippet } = $props();

  // The frame is built again for another case (see +layout.svelte), so the id is read once.
  const caseId = untrack(() => id);
  const cases = provideCaseStore(new CaseStore(apiCaseClient, caseId));
  const run = provideRunStore(new RunStore({ cases }));
  void cases.load();
  run.start();

  // Every saved copy of the case may change the search: the run store waits a moment, then estimates, and starts a small search by itself.
  $effect(() => {
    if (cases.loading || cases.loadError) return;
    void cases.case;
    untrack(() => run.schedule());
  });

  const here = $derived(screenOf(page.url.pathname));
  $effect(() => {
    if (here) rememberScreen(caseId, here);
  });

  // Closing or reloading the tab with edits that did not reach the server asks first; moving inside the app saves them on the way out.
  beforeNavigate(({ willUnload, cancel }) => {
    if (willUnload && cases.unsaved) cancel();
  });
  onDestroy(() => {
    run.destroy();
    void cases.leave();
  });

  const ROUTES = {
    setup: '/rectify/[id]/setup',
    questions: '/rectify/[id]/questions',
    events: '/rectify/[id]/events',
    candidates: '/rectify/[id]/candidates',
    review: '/rectify/[id]/review',
  } as const;
  const tabs = $derived(
    SCREENS.map((s) => ({
      s,
      label: t(`rectify.tab.${s}`),
      href: resolve(ROUTES[s], { id: caseId }),
      current: here === s,
    })),
  );

  // The steps sit above each step's one h1: a keyboard or screen-reader user meets them on every step, so the first stop is a link past
  // them, to the heading of the step.
  function toHeading(e: MouseEvent) {
    const h1 = document.querySelector<HTMLElement>('main h1');
    if (!h1) return;
    e.preventDefault();
    h1.tabIndex = -1;
    h1.focus();
    h1.scrollIntoView?.({ block: 'start' });
  }
</script>

<div class="shell" data-case-shell>
  <a class="skip" href="#main" onclick={toHeading}>{t('rectify.shell.skip')}</a>
  <div class="bar">
    <a class="back" href={resolve('/rectify')}>{t('rectify.shell.back')}</a>
    <p class="name">{cases.view?.title ?? ''}</p>
    <SavedStatus status={cases.status} error={cases.error} onretry={() => void cases.flush()} />
  </div>
  {#if cases.loadError}
    <ErrorState
      error={cases.loadError}
      title={t('rectify.shell.loadFailed')}
      onretry={() => void cases.load()}
    />
  {:else}
    <nav aria-label={t('rectify.shell.tabs')}>
      <ul>
        {#each tabs as tab (tab.s)}
          <li><a href={tab.href} aria-current={tab.current ? 'page' : undefined}>{tab.label}</a></li>
        {/each}
      </ul>
    </nav>
    <RunPanel />
  {/if}
</div>

{#if !cases.loadError}
  {@render children()}
  <div class="shell foot"><CaveatNote /></div>
{/if}

<style>
  .shell {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    width: 100%;
    max-width: 78rem;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) 0;
  }
  @media (min-width: 64rem) {
    .shell {
      padding: var(--sp-6) var(--sp-6) 0;
    }
  }
  .foot {
    padding-block: var(--sp-5);
  }
  /* Out of sight until it has the focus, then in the flow (it hides nothing). */
  .skip:not(:focus) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    white-space: nowrap;
    clip-path: inset(50%);
  }
  .skip:focus {
    align-self: flex-start;
    padding: var(--sp-2) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-accent);
    color: var(--c-on-accent);
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-4);
  }
  .name {
    flex: 1 1 12rem;
    min-width: 0;
    margin: 0;
    font-weight: var(--fw-semibold);
    overflow-wrap: anywhere;
  }
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  nav a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    text-decoration: none;
  }
  nav a:hover {
    border-color: var(--c-ink-muted);
  }
  /* The current step: a heavier edge and a bold name, so it is not told by colour alone. */
  nav a[aria-current='page'] {
    border-color: var(--c-ink);
    border-width: 2px;
    font-weight: var(--fw-semibold);
  }
</style>
