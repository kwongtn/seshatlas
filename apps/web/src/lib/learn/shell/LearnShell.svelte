<script lang="ts">
  // The top of every page of the learners' section (M8.5 L8a, ADR-0099): what the section is, said plainly; the lab switcher; the
  // sandbox person named as fictional; the one "Use a person's chart" button and its banner; the offline message; and the way to the
  // places of the app where the people you recorded and their charts live. The labs are not told about any of it (see the layout).

  import { resolve } from '$app/paths';
  import Hint from '../../help/Hint.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { learnLink } from '../link.svelte.js';
  import LabSwitcher from './LabSwitcher.svelte';
  import PersonControls from './PersonControls.svelte';

  // The shell sits above the page's one h1 (ADR-0100): a keyboard or screen-reader user meets it on every page of the section, so the first
  // stop is a link past it, to the heading of the page (the focus goes to the h1 itself, which a screen reader then reads).
  function toHeading(e: MouseEvent) {
    const h1 = document.querySelector<HTMLElement>('main h1');
    if (!h1) return;
    e.preventDefault();
    h1.tabIndex = -1;
    h1.focus();
    h1.scrollIntoView?.({ block: 'start' });
  }
</script>

<div class="top">
  <a class="skip" href="#main" onclick={toHeading}>{t('learn.shell.skip')}</a>
  <section class="intro" aria-label={t('nav.learn')}>
    <p>
      {t('learn.shell.intro')}
      <Hint term="app:learn-sandbox" subject="chart" />
    </p>
    <p>{t('learn.shell.sample')}</p>
    <p>
      {t('learn.shell.elsewhere')}
      <a href={resolve('/entities')}>{t('nav.entities')}</a>,
      <a href={resolve('/settings')}>{t('nav.settings')}</a>.
    </p>
    {#if learnLink.unreachable}<p class="offline" role="status">{t('offline.learn')}</p>{/if}
  </section>
  <LabSwitcher />
  <PersonControls />
</div>

<style>
  .top {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    width: 100%;
    max-width: 78rem;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) 0;
  }
  @media (min-width: 64rem) {
    .top {
      padding: var(--sp-6) var(--sp-6) 0;
    }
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
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    max-width: var(--measure);
    font-size: var(--fs-sm);
  }
  .intro p {
    margin: 0;
  }
  .offline {
    padding: var(--sp-2) var(--sp-3);
    border: 2px solid var(--c-warning);
    background: var(--c-warning-soft);
    font-weight: var(--fw-medium);
  }
</style>
