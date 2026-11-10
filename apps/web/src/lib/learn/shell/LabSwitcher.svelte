<script lang="ts">
  // The lab switcher of the learners' section: plain links (so every lab is reachable by keyboard, by touch and from a bookmark), the
  // current one marked with `aria-current` and not by colour alone. The labs are routes of their own; the switcher only links to them.

  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { t } from '../../i18n/index.svelte.js';

  const path = $derived(page.url.pathname.replace(/\/$/, ''));
  const labs = $derived([
    { href: resolve('/learn'), label: t('learn.shell.nav.index'), here: path === '/learn' },
    {
      href: resolve('/learn/western'),
      label: t('learn.west.title'),
      here: path === '/learn/western',
    },
    { href: resolve('/learn/ziwei'), label: t('learn.zw.title'), here: path === '/learn/ziwei' },
    { href: resolve('/learn/bazi'), label: t('learn.bz.title'), here: path === '/learn/bazi' },
  ]);
</script>

<nav class="labs" aria-label={t('learn.shell.nav.label')}>
  <ul>
    {#each labs as lab (lab.href)}
      <li>
        <a href={lab.href} aria-current={lab.here ? 'page' : undefined}>{lab.label}</a>
      </li>
    {/each}
  </ul>
</nav>

<style>
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  a {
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
  a:hover {
    border-color: var(--c-ink-muted);
  }
  /* The current lab: a heavier edge and a bold name, so it is not told by colour alone. */
  a[aria-current='page'] {
    border-color: var(--c-ink);
    border-width: 2px;
    font-weight: var(--fw-semibold);
  }
</style>
