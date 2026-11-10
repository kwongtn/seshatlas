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
</script>

<div class="top">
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
