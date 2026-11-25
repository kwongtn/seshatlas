<script lang="ts">
  // The Timing panel of the Western tab (SPEC §12.11, MM.4a): one technique (a return, a progression, a solar arc or a profection)
  // for a target the person types. It asks the server only when Compute is pressed, never on mount or on a change; it has no default
  // target; the answer is shown here and kept nowhere (no copy, no export, no print, not in the offline cache or the remembered tab),
  // and it is gone when the person leaves the entity. The Western tables are the ones of the chart; nothing here says what a return,
  // a house, a ruler or an arc means (P2).
  import {
    type EntityTiming,
    type EntityView,
    TIMING_BODIES,
    TIMING_TECHNIQUES,
    type TimingBody,
    type WesternPayload,
  } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Select from '../components/Select.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import AspectsTable from './AspectsTable.svelte';
  import CountsTable from './CountsTable.svelte';
  import { chartFixes, chartReasonText } from './fixes.js';
  import HousesTable from './HousesTable.svelte';
  import { bodyName, pickName } from './labels.js';
  import { chartLang, chartT } from './language.js';
  import PositionsTable from './PositionsTable.svelte';
  import { momentOf, readPlace, timingPayload, timingQuery } from './timing.js';

  let { entity }: { entity: EntityView } = $props();
  const tc = chartT();
  const lang = chartLang();
  const uid = $props.id();

  let formEl = $state<HTMLFormElement>();
  let technique = $state<(typeof TIMING_TECHNIQUES)[number]>(TIMING_TECHNIQUES[0]);
  let body = $state<TimingBody | ''>('');
  let target = $state('');
  let lat = $state<string | number | null>('');
  let lon = $state<string | number | null>('');
  let pass = $state<string | number | null>('');
  let bodyError = $state('');
  let placeError = $state('');
  let passError = $state('');

  // Held here only: never in storage, the offline cache or the remembered tab.
  let result = $state.raw<EntityTiming | null>(null);
  let failed = $state.raw<unknown>(null);
  let busy = $state(false);
  let announce = $state('');
  let ctl: AbortController | undefined;

  const ok = $derived(result?.status === 'ok' ? result : null);
  const payload = $derived(ok ? timingPayload(ok.payload) : null);
  const block = $derived(payload?.technique);
  // The crossings a planetary return listed: the pass number is asked for only once they are known.
  const passCount = $derived(
    technique === 'planetary-return' ? (block?.passes?.list.length ?? 0) : 0,
  );
  const text = (v: string | number | null) => String(v ?? '').trim();

  // The person left this entity (or the panel closed): the answer and any request in flight go.
  $effect(() => {
    void entity.id;
    untrack(() => {
      ctl?.abort();
      result = null;
      failed = null;
      busy = false;
      announce = '';
      pass = '';
    });
  });
  $effect(() => () => ctl?.abort());

  async function compute() {
    bodyError = placeError = passError = '';
    const place = readPlace(text(lat), text(lon));
    if (technique === 'planetary-return' && !body) bodyError = t('charts.timing.bodyRequired');
    if (place === 'pair') placeError = t('charts.timing.placePair');
    else if (place === 'range') placeError = t('charts.timing.placeRange');
    const n = text(pass);
    const passNo = passCount > 0 && n !== '' ? Number(n) : null;
    if (passNo !== null && !(Number.isInteger(passNo) && passNo >= 1 && passNo <= passCount))
      passError = t('charts.timing.passInvalid', { count: passCount });
    if (bodyError || placeError || passError) {
      await tick();
      formEl?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    ctl?.abort();
    const mine = new AbortController();
    ctl = mine;
    busy = true;
    failed = null;
    announce = t('charts.timing.working');
    try {
      const r = await call('GET /api/entities/:id/charts/timing', {
        params: { id: entity.id },
        query: timingQuery({
          technique,
          target,
          body,
          pass: passNo,
          place: typeof place === 'object' ? place : null,
        }),
        signal: mine.signal,
      });
      if (mine.signal.aborted) return;
      result = r;
      announce =
        r.status === 'ok'
          ? t('charts.timing.done', {
              technique: t(`charts.timing.technique.${r.technique}`),
              target: target.trim(),
            })
          : t('charts.timing.failed');
    } catch (e) {
      if (mine.signal.aborted) return;
      result = null;
      failed = e;
      announce = t('charts.timing.failed');
    } finally {
      if (ctl === mine) busy = false;
    }
  }

  // ---- the answer, in the chart language ----
  const word = (prefix: string, v: string | null | undefined): string => {
    if (!v) return '';
    const key = `${prefix}${v}` as MessageKey;
    const out = tc(key);
    return out === key ? v : out;
  };
  const natal = $derived(payload?.natal?.status === 'ok' ? payload.natal : null);
  const houses = $derived(natal?.houses.status === 'ok' ? natal.houses : null);
  const labels = $derived(payload?.labels);
  // Bodies the chart could not place, each with the reason: never left out without a word.
  const left = $derived(natal?.unavailable ?? []);
  const name = (id: string) => bodyName(labels, id, lang());
  const yearLength = $derived.by(() => {
    const y = block?.options.progression_year_length;
    if (!y) return '';
    // A pack's name often holds the days already; the days are shown once.
    const named = pickName(labels?.year_length, lang()) ?? y.id;
    return named.includes(String(y.days))
      ? named
      : tc('charts.timing.yearLengthDays', { name: named, days: String(y.days) });
  });
  const options = $derived.by(() => {
    const o = payload?.options;
    if (!o) return '';
    const zodiac = [
      word('charts.set.zodiac.', o.zodiac),
      o.zodiac === 'sidereal' && o.ayanamsa ? word('charts.ayanamsa.', o.ayanamsa) : '',
    ]
      .filter(Boolean)
      .join(', ');
    return `${tc('charts.set.houseSystem')}: ${word('charts.house.', o.houses)}; ${tc('charts.set.zodiac')}: ${zodiac}`;
  });
</script>

<section class="timing" aria-labelledby="{uid}-h">
  <h3 id="{uid}-h">{t('charts.timing.title')}</h3>
  <p class="meta">{t('charts.timing.lead')}</p>

  <form
    bind:this={formEl}
    novalidate
    onsubmit={(e) => {
      e.preventDefault();
      compute();
    }}
  >
    <Select
      label={t('charts.timing.technique')}
      bind:value={technique}
      onchange={() => (pass = '')}
      options={TIMING_TECHNIQUES.map((v) => ({ value: v, label: t(`charts.timing.technique.${v}`) }))}
    />
    {#if technique === 'planetary-return'}
      <Select
        label={t('charts.timing.body')}
        bind:value={body}
        onchange={() => (pass = '')}
        error={bodyError || undefined}
        options={[
          { value: '', label: t('charts.timing.bodyChoose') },
          ...TIMING_BODIES.map((v) => ({ value: v, label: t(`charts.body.${v}`) })),
        ]}
      />
    {/if}
    <TextInput
      label={t('charts.timing.target')}
      hint={t('charts.timing.targetHint')}
      bind:value={target}
      oninput={() => (pass = '')}
      maxlength={10}
      autocomplete="off"
      spellcheck={false}
    />
    <fieldset class="place">
      <legend>{t('charts.timing.place')}</legend>
      <p class="meta">{t('charts.timing.placeHint')}</p>
      <div class="pair">
        <TextInput
          type="number"
          step="any"
          inputmode="decimal"
          label={t('charts.timing.lat')}
          error={placeError || undefined}
          bind:value={lat}
        />
        <TextInput
          type="number"
          step="any"
          inputmode="decimal"
          label={t('charts.timing.lon')}
          bind:value={lon}
        />
      </div>
    </fieldset>
    {#if passCount > 0}
      <TextInput
        type="number"
        min="1"
        max={passCount}
        step="1"
        label={t('charts.timing.pass')}
        hint={t('charts.timing.passHint', { count: passCount })}
        error={passError || undefined}
        bind:value={pass}
      />
    {/if}
    <div class="go"><Button type="submit" variant="primary" loading={busy}>{t('charts.timing.compute')}</Button></div>
  </form>
  <span class="visually-hidden" role="status">{announce}</span>

  {#if failed}
    <ErrorState compact error={failed} onretry={compute} title={t('charts.timing.failed')} />
  {:else if result?.status === 'not_computable'}
    <div class="state" role="note">
      <p><strong>{t('charts.notShown')}</strong></p>
      <p>{chartReasonText('western-timing', result.reason, result.technique)}</p>
      <p class="fixes">
        {#each chartFixes(result.reason, entity.id, 'western-timing') as f (f.href)}<a href={f.href}>{f.label}</a>{/each}
      </p>
    </div>
  {:else if ok && payload && block}
    <div class="result" lang={lang()} aria-busy={busy}>
      {#if ok.approximate_time}<p class="note">{tc('charts.approx')}</p>{/if}
      <h4>
        {block.instant
          ? tc('charts.timing.headingMoment', {
              technique: tc(`charts.timing.technique.${block.technique}`),
              target: block.target,
              moment: momentOf(block.instant),
            })
          : tc('charts.timing.heading', {
              technique: tc(`charts.timing.technique.${block.technique}`),
              target: block.target,
            })}
      </h4>
      <ul class="facts">
        <li>
          {tc('charts.timing.placeLine', {
            lat: String(block.options.place.lat),
            lon: String(block.options.place.lon),
            source: block.options.place.source,
          })}
        </li>
        {#if block.passes}
          <li>{tc('charts.timing.bodyLine', { name: name(block.passes.body) })}</li>
        {:else if block.arc}
          <li>{tc('charts.timing.arc', { degrees: String(block.arc.degrees), kind: block.arc.kind })}</li>
          {#if yearLength}<li>{tc('charts.timing.yearLength', { name: yearLength })}</li>{/if}
          <li>{tc('charts.timing.targetMoment', { moment: momentOf(payload.as_of) })}</li>
        {:else if block.profection}
          <li>{tc('charts.timing.age', { age: block.profection.age })}</li>
          <li>{tc('charts.timing.house', { house: block.profection.house })}</li>
          <li>{tc('charts.timing.sign', { sign: tc(`sky.sign.${block.profection.sign}`) })}</li>
          <li>{tc('charts.timing.ruler', { name: name(block.profection.ruler) })}</li>
          <li>
            {tc('charts.timing.rulerSet', {
              name: pickName(labels?.rulership_set, lang()) ?? block.options.profection_rulers ?? '',
            })}
          </li>
          <li>{tc('charts.timing.targetMoment', { moment: momentOf(payload.as_of) })}</li>
        {:else if yearLength}
          <li>{tc('charts.timing.yearLength', { name: yearLength })}</li>
        {/if}
        <li>
          {tc(block.arc ? 'charts.timing.natalMoved' : block.profection ? 'charts.timing.natalAsIs' : 'charts.timing.castAt')}
        </li>
      </ul>
      {#if block.passes}
        <h4>{tc('charts.timing.passes')}</h4>
        <ul class="facts">
          {#each block.passes.list as x (x.n)}
            <li>
              {tc('charts.timing.passLine', {
                n: x.n,
                moment: momentOf(x.instant),
                direction: x.direction,
                chosen: x.n === block.passes.chosen ? 'yes' : 'no',
              })}
            </li>
          {/each}
        </ul>
      {/if}
      <h4>{tc('charts.timing.chart')}</h4>
      {#if natal}
        {#if houses}
          <HousesTable
            cusps={houses.cusps}
            caption={tc('charts.we.housesCaption', { system: word('charts.house.', houses.used) })}
          />
          {#if natal.angles.length}
            <PositionsTable positions={natal.angles} caption={tc('charts.we.angles')} {labels} />
          {/if}
        {/if}
        <PositionsTable positions={natal.bodies} caption={tc('charts.timing.bodies')} {labels} />
        <CountsTable payload={payload as WesternPayload} />
        {#if left.length}
          <div>
            <h4>{tc('charts.we.left')}</h4>
            <ul class="facts">
              {#each left as u (u.id)}
                <li>{tc('charts.we.leftItem', { name: name(u.id), reason: u.reason })}</li>
              {/each}
            </ul>
          </div>
        {/if}
        <AspectsTable aspects={natal.aspects} caption={tc('charts.timing.aspects')} {labels} />
      {:else}
        <p class="meta">{tc('charts.we.natalMissing')}</p>
      {/if}
      <p class="meta">{tc('charts.options')}: {options}</p>
      <p class="foot">{tc('sky.footer', { provider: 'western-timing', version: ok.provider_version })}</p>
    </div>
  {/if}
</section>

<style>
  .timing,
  form,
  .result {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  form {
    max-width: 28rem;
  }
  /* The answer is shown on the page and nowhere else: it is not printed either. */
  @media print {
    .timing {
      display: none;
    }
  }
  h3 {
    font-size: var(--fs-md);
  }
  h4 {
    font-size: var(--fs-md);
  }
  .place {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  .place legend {
    padding: 0;
    font-weight: var(--fw-medium);
  }
  .pair {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
  }
  .go {
    display: flex;
  }
  .state,
  .note {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .fixes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
  }
  .fixes a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .facts {
    margin: 0;
    padding-inline-start: 1.4em;
    font-size: var(--fs-sm);
  }
  .foot {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
    font-style: italic;
  }
</style>
