<script lang="ts">
  // Gematria (SPEC §12.16): one table of cipher names and numbers, in the order of the pack: the value of the Hebrew spelling typed on the
  // entity in each cipher of the school. Numbers only (P2): nothing says what a letter or a number means, no word with a matching value
  // is listed, and the payload holds no spelling and no value of a single letter, so the tab shows none. One value to a cell (three to
  // six digits: the redactor reads a run of digits as a telephone number). No glossary, no (i) button, no picture and no print view; copy
  // as text stays.
  import type { GematriaName, GematriaPayload } from '@seshatlas/core';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { chartLang, chartT } from './language.js';

  let { payload }: { payload: GematriaPayload } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  const word = (key: string) => {
    const text = t(key as MessageKey);
    return text === key ? '' : text;
  };
  /** A name of the payload's labels in the chart language, else the catalog's for a built-in id, else English, else the id. */
  function nameIn(label: GematriaName | undefined, id: string): string {
    const known = word(`charts.gem.name.${id}`);
    if (lang() === 'en') return label?.en ?? (known || id);
    const own = lang() === 'zh-TW' ? label?.['zh-TW'] : label?.['zh-CN'];
    return own ?? (known || (label?.en ?? id));
  }
  const rows = $derived(
    Object.entries(payload.values).map(([id, n]) => ({
      id,
      name: nameIn(payload.labels?.ciphers?.[id], id),
      value: n,
    })),
  );
  const school = $derived(nameIn(payload.labels?.school, payload.pack.school));
</script>

<div class="gem">
  <section aria-labelledby="gem-{uid}-values" data-section="values">
    <h4 id="gem-{uid}-values">{t('charts.gem.values')}</h4>
    <ScrollRegion label={t('charts.gem.values')} hint={t('charts.scroll')}>
      <table class="calc" data-table="values">
        <caption class="visually-hidden">{t('charts.gem.values')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('charts.gem.cipher')}</th>
            <th scope="col">{t('charts.gem.value')}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as r (r.id)}
            <tr><th scope="row">{r.name}</th><td>{r.value}</td></tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
  </section>

  <p class="note">
    {t('charts.zw.pack')}: {payload.pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {school}
  </p>
</div>

<style>
  .gem {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  td {
    font-variant-numeric: tabular-nums;
  }
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
