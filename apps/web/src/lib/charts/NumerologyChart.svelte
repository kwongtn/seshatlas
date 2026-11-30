<script lang="ts">
  // Numerology (SPEC §12.15): numbers and the tradition's names only, in the order of the payload: the numbers of the date of birth
  // (life path, birthday), the numbers of the name (expression, soul urge, personality, maturity), the karmic debt numbers and lessons,
  // the pinnacles with their ages, the challenges and the bridge numbers. Each is a plain name and numbers, one number to a cell (a row
  // of digits with spaces would be read as a telephone number by the redactor), with no sentence beside it: nothing here says what a
  // number, a pinnacle, a challenge, a debt or a lesson means (P2). The payload holds no spelling and no letter-by-letter breakdown, so
  // the tab shows none. A part that cannot be computed says why in one plain sentence and names the fix. The personal year, month and
  // day are not in the payload: the panel below works them out on this page from a date the person types (nothing saved or sent).
  // The tab stays a table until the person chooses "Picture and table" (remembered per viewer on this device): the picture of the pinnacles
  // and challenges (MM.D, wave 2) then stands above the tables, which are its twin. Copy as text stays.
  import type { EntityView, NumerologyName, NumerologyPayload } from '@seshatlas/core';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { CYCLE_DENSITIES, type CycleDensity } from './cycles-figure.js';
  import { readStored, writeStored } from './figure.js';
  import { chartLang, chartT } from './language.js';
  import NumerologyCyclesPanel from './NumerologyCyclesPanel.svelte';
  import NumerologyPinnacles from './NumerologyPinnacles.svelte';
  import { pictureState } from './picture-state.svelte.js';

  let {
    payload,
    birthHref,
    entity,
    print = false,
  }: {
    payload: NumerologyPayload;
    /** The entity form's birth section; the spellings section is on the same page. */
    birthHref?: string | undefined;
    /** The entity, for the cycles panel (its birth date, and the id that clears it). */
    entity?: EntityView | undefined;
    /** The print view: the picture is always drawn above the tables and the choices are not offered. */
    print?: boolean;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();

  // ---- the picture (MM.D): the tab stays a table until the person chooses "Picture and table"; the choices are remembered per viewer ----
  const VIEW_KEY = 'seshatlas.charts.numerology.view';
  const DENSITY_KEY = 'seshatlas.charts.numerology.density';
  type View = 'table' | 'picture';
  const stored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T =>
    allowed.find((a) => a === readStored(key)) ?? fallback;
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let view = $state<View>(
    print ? 'picture' : stored<View>(VIEW_KEY, ['table', 'picture'], 'table'),
  );
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let density = $state<CycleDensity>(
    print ? 'labelled' : stored<CycleDensity>(DENSITY_KEY, CYCLE_DENSITIES, 'labelled'),
  );
  // What this picture shows now, for "Save as a picture" (its one option is the detail).
  const picture = pictureState();
  $effect(() => {
    if (picture && !print) picture.numerology = { density };
  });
  $effect(() => () => {
    if (picture) picture.numerology = null;
  });

  /** A term of the catalog, or `fallback` when this version has no such key (an id read from stored data). */
  const word = (key: string, fallback: string) => {
    const text = t(key as MessageKey);
    return text === key ? fallback : text;
  };
  /** The name of a number kind (`life_path`, `expression`, ...). */
  const kind = (k: string) => word(`charts.num.k.${k}`, k);
  const spellingHref = $derived(birthHref?.replace(/#birth$/, '#ef-spellings'));

  /** The school's name: the payload's own in the chart language, else the catalog's for a built-in school, else English, else the id. */
  function nameIn(label: NumerologyName | undefined, id: string): string {
    const known = word(`charts.num.school.${id}`, '');
    if (lang() === 'en') return label?.en ?? (known || id);
    const own = lang() === 'zh-TW' ? label?.['zh-TW'] : label?.['zh-CN'];
    return own ?? (known || (label?.en ?? id));
  }
  const school = $derived(nameIn(payload.labels?.school, payload.pack.school));

  /** "11, 22 and 33", "11 and 22", "11" or "none" (as the copied text writes it). */
  function listIn(xs: readonly number[]): string {
    if (xs.length === 0) return t('charts.num.none');
    if (xs.length === 1) return String(xs[0]);
    return `${xs.slice(0, -1).join(t('charts.num.comma'))}${t('charts.num.and')}${xs[xs.length - 1]}`;
  }
  const options = $derived(
    [
      `${t('charts.num.masters')} ${listIn(payload.options.master_list)}`,
      t(payload.options.y_rule === 'vowel' ? 'charts.num.y.vowel' : 'charts.num.y.consonant'),
      t(
        payload.options.life_path_method === 'sum-digits'
          ? 'charts.num.lp.sumDigits'
          : 'charts.num.lp.reduceParts',
      ),
    ].join('; '),
  );

  const DATE_KEYS = ['life_path', 'birthday'] as const;
  const NAME_KEYS = ['expression', 'soul_urge', 'personality', 'maturity'] as const;
  type NumKey = (typeof DATE_KEYS)[number] | (typeof NAME_KEYS)[number];
  const numberOf = (k: NumKey) => payload[k];

  /** Every part that is not computed, with its reason: the fixes below name what to add. */
  const reasons = $derived.by(() => {
    const out = new Set<string>();
    const add = (x: object) => {
      if ('status' in x && 'reason' in x) out.add(String(x.reason));
    };
    for (const k of [...DATE_KEYS, ...NAME_KEYS]) add(numberOf(k));
    for (const k of ['karmic_debt', 'karmic_lessons', 'pinnacles', 'challenges'] as const)
      add(payload[k]);
    for (const b of payload.bridges) add(b);
    return out;
  });
  const needsBirth = $derived(reasons.has('birth_required'));
  const needsSpelling = $derived(
    ['spelling_required', 'spelling_unsupported', 'no_letters'].some((r) => reasons.has(r)),
  );
</script>

{#snippet notComputed(reason: string)}
  {t('charts.num.part', { reason })}
{/snippet}

{#snippet numbers(title: string, key: string, keys: readonly NumKey[])}
  <ScrollRegion label={title} hint={t('charts.scroll')}>
    <table class="calc" data-table={key}>
      <caption class="visually-hidden">{title}</caption>
      <thead>
        <tr>
          <th scope="col">{t('charts.num.nameOf')}</th>
          <th scope="col">{t('charts.num.number')}</th>
          <th scope="col">{t('charts.num.compound')}</th>
        </tr>
      </thead>
      <tbody>
        {#each keys as k (k)}
          {@const n = numberOf(k)}
          <tr data-row={k}>
            <th scope="row">{kind(k)}</th>
            {#if 'status' in n}
              <td colspan="2">{@render notComputed(n.reason)}</td>
            {:else}
              <td>{n.number}</td>
              <td>{n.compound}</td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </ScrollRegion>
{/snippet}

<div class="num">
  {#if !print}
    <div class="view">
      <Segmented
        size="sm"
        label={t('charts.pic.view')}
        options={[
          { value: 'table', label: t('charts.pic.viewTable') },
          { value: 'picture', label: t('charts.pic.viewPicture') },
        ]}
        bind:value={view}
        onchange={(v) => writeStored(VIEW_KEY, v)}
      />
    </div>
  {/if}
  {#if view === 'picture'}
    <NumerologyPinnacles
      {payload}
      bind:density
      tableId="num-{uid}-pinnacles"
      {print}
      ondensity={(v) => writeStored(DENSITY_KEY, v)}
    />
  {/if}

  <section aria-labelledby="num-{uid}-date" data-section="date">
    <h4 id="num-{uid}-date">{t('charts.num.dateNumbers')}</h4>
    {@render numbers(t('charts.num.dateNumbers'), 'date-numbers', DATE_KEYS)}
  </section>

  <section aria-labelledby="num-{uid}-name" data-section="name">
    <h4 id="num-{uid}-name">{t('charts.num.nameNumbers')}</h4>
    {@render numbers(t('charts.num.nameNumbers'), 'name-numbers', NAME_KEYS)}
  </section>

  <section aria-labelledby="num-{uid}-debt" data-section="karmic_debt">
    <h4 id="num-{uid}-debt">{kind('karmic_debt')}</h4>
    {#if 'status' in payload.karmic_debt}
      <p class="note">{@render notComputed(payload.karmic_debt.reason)}</p>
    {:else if payload.karmic_debt.length === 0}
      <p class="note">{t('charts.num.none')}</p>
    {:else}
      <ScrollRegion label={kind('karmic_debt')} hint={t('charts.scroll')}>
        <table class="calc" data-table="karmic-debt">
          <caption class="visually-hidden">{kind('karmic_debt')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.num.from')}</th>
              <th scope="col">{t('charts.num.number')}</th>
            </tr>
          </thead>
          <tbody>
            {#each payload.karmic_debt as d (d.from)}
              <tr><th scope="row">{kind(d.from)}</th><td>{d.number}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {/if}
  </section>

  <section aria-labelledby="num-{uid}-lessons" data-section="karmic_lessons">
    <h4 id="num-{uid}-lessons">{kind('karmic_lessons')}</h4>
    {#if 'status' in payload.karmic_lessons}
      <p class="note">{@render notComputed(payload.karmic_lessons.reason)}</p>
    {:else if payload.karmic_lessons.length === 0}
      <p class="note">{t('charts.num.none')}</p>
    {:else}
      <ScrollRegion label={kind('karmic_lessons')} hint={t('charts.scroll')}>
        <table class="calc" data-table="karmic-lessons">
          <caption class="visually-hidden">{kind('karmic_lessons')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.num.nth')}</th>
              <th scope="col">{t('charts.num.number')}</th>
            </tr>
          </thead>
          <tbody>
            {#each payload.karmic_lessons as n, i (i)}
              <tr><th scope="row">{i + 1}</th><td>{n}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {/if}
  </section>

  <section aria-labelledby="num-{uid}-pinnacles" data-section="pinnacles">
    <h4 id="num-{uid}-pinnacles">{kind('pinnacles')}</h4>
    {#if 'status' in payload.pinnacles}
      <p class="note">{@render notComputed(payload.pinnacles.reason)}</p>
    {:else}
      <ScrollRegion label={kind('pinnacles')} hint={t('charts.scroll')}>
        <table class="calc" data-table="pinnacles">
          <caption class="visually-hidden">{kind('pinnacles')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.num.nth')}</th>
              <th scope="col">{t('charts.num.number')}</th>
              <th scope="col">{t('charts.num.compound')}</th>
              <th scope="col">{t('charts.num.fromAge')}</th>
              <th scope="col">{t('charts.num.toAge')}</th>
            </tr>
          </thead>
          <tbody>
            {#each payload.pinnacles as r, i (i)}
              <tr>
                <th scope="row">{i + 1}</th>
                <td>{r.number}</td>
                <td>{r.compound}</td>
                <td>{r.first_age}</td>
                <td>{r.last_age ?? t('charts.num.none')}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {/if}
  </section>

  <section aria-labelledby="num-{uid}-challenges" data-section="challenges">
    <h4 id="num-{uid}-challenges">{kind('challenges')}</h4>
    {#if 'status' in payload.challenges}
      <p class="note">{@render notComputed(payload.challenges.reason)}</p>
    {:else}
      <ScrollRegion label={kind('challenges')} hint={t('charts.scroll')}>
        <table class="calc" data-table="challenges">
          <caption class="visually-hidden">{kind('challenges')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.num.nth')}</th>
              <th scope="col">{t('charts.num.number')}</th>
            </tr>
          </thead>
          <tbody>
            {#each payload.challenges as n, i (i)}
              <tr><th scope="row">{i + 1}</th><td>{n}</td></tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {/if}
  </section>

  <section aria-labelledby="num-{uid}-bridges" data-section="bridges">
    <h4 id="num-{uid}-bridges">{kind('bridges')}</h4>
    <ScrollRegion label={kind('bridges')} hint={t('charts.scroll')}>
      <table class="calc" data-table="bridges">
        <caption class="visually-hidden">{kind('bridges')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('charts.num.between')}</th>
            <th scope="col">{t('charts.num.number')}</th>
          </tr>
        </thead>
        <tbody>
          {#each payload.bridges as b (b.between.join())}
            <tr>
              <th scope="row">{kind(b.between[0])} / {kind(b.between[1])}</th>
              <td>{#if 'status' in b}{@render notComputed(b.reason)}{:else}{b.number}{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
  </section>

  {#if needsBirth || needsSpelling}
    <p class="note fixes">
      {#if needsBirth && birthHref}<a href={birthHref}>{t('charts.fix.num.birth')}</a>{/if}
      {#if needsSpelling && spellingHref}<a href={spellingHref}>{t('charts.fix.num.spelling')}</a>{/if}
    </p>
  {/if}

  <p class="note">
    {t('charts.zw.pack')}: {payload.pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {school};
    {options}
  </p>

  {#if entity?.birth && !print}
    <NumerologyCyclesPanel {entity} masters={payload.options.cycle_master_list} />
  {/if}
</div>

<style>
  .num {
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
  .view {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
  }
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .fixes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
  }
</style>
