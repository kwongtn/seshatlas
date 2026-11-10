<script lang="ts">
  // The index of the learners' section: the three labs, each a link with one plain sentence about what it moves. No lab is mounted here,
  // so nothing on this page asks the server for anything.
  import Page from '#lib/components/Page.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { resolve } from '$app/paths';

  const labs = $derived([
    {
      href: resolve('/learn/western'),
      title: t('learn.west.title'),
      text: t('learn.shell.lab.western'),
    },
    { href: resolve('/learn/ziwei'), title: t('learn.zw.title'), text: t('learn.shell.lab.ziwei') },
    { href: resolve('/learn/bazi'), title: t('learn.bz.title'), text: t('learn.shell.lab.bazi') },
  ]);
</script>

<Page title={t('learn.shell.index.title')} lead={t('learn.shell.index.lead')} width="wide">
  <ul class="labs">
    {#each labs as lab (lab.href)}
      <li>
        <h2><a href={lab.href}>{lab.title}</a></h2>
        <p>{lab.text}</p>
      </li>
    {/each}
  </ul>
</Page>

<style>
  .labs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  h2 {
    margin: 0 0 var(--sp-2);
    font-size: var(--fs-lg);
  }
  p {
    margin: 0;
  }
</style>
