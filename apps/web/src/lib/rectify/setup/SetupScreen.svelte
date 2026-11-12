<script lang="ts">
  // The Set-up screen of a case (plan 8, MRE.3 U2). Everything here is optional and saves as it changes, through the case store. It sets
  // what is searched: the range, the places, the gender, the clock rules, the pillar conventions, where a search runs and whether soft
  // evidence is on. It never runs anything; the run panel (estimate, warning, Run) belongs to the case layout.
  import { type QuestionPack, RECTIFY_LIMITS, type RectifyCapabilities } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { call } from '../../api/client.svelte.js';
  import ErrorState from '../../components/ErrorState.svelte';
  import Page from '../../components/Page.svelte';
  import Segmented from '../../components/Segmented.svelte';
  import Select from '../../components/Select.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { datedEvents } from '../case/events.js';
  import { type CaseStore, useCaseStore } from '../case/store.svelte.js';
  import SoftToggle from '../soft/SoftToggle.svelte';
  import CivilField from './CivilField.svelte';
  import PlacesField from './PlacesField.svelte';
  import RangeField from './RangeField.svelte';
  import SchoolsField from './SchoolsField.svelte';
  import { choiceOfOrder, ORDER_OF, RUNNER_CHOICES, type RunnerChoice, SPAN } from './setup.js';

  interface Props {
    /** The `[id]` layout provides it; a test passes one. */
    store?: CaseStore;
  }
  let { store = useCaseStore() }: Props = $props();

  const settings = $derived(store.settings);

  let pack = $state.raw<QuestionPack | null>(null);
  let packState = $state<'loading' | 'ready' | 'failed'>('loading');
  let caps = $state.raw<RectifyCapabilities | null>(null);

  // The case's own pack when it has one (a case keeps the pack it was made with), else the active one. Read once the case is here.
  let asked = false;
  $effect(() => {
    if (store.loading || store.loadError || asked) return;
    asked = true;
    const ref = untrack(() => store.case?.packs.rectification?.ref);
    call('GET /api/rectify/pack', { query: ref ? { ref } : {} }).then(
      (v) => {
        pack = v.pack;
        packState = 'ready';
      },
      () => {
        packState = 'failed';
      },
    );
    call('GET /api/rectify/capabilities').then(
      (c) => {
        caps = c;
      },
      () => {
        // the order is still editable; only the note about the server is left out
      },
    );
  });

  const server = $derived(caps?.compute.server);
  const orderUsesServer = $derived(settings ? settings.runner_order.includes('server') : false);
  const runnerOptions = $derived(
    RUNNER_CHOICES.map((value) => ({ value, label: t(`rectify.setup.runner.${value}`) })),
  );
</script>

<Page title={t('rectify.setup.title')} lead={t('rectify.setup.lead')} width="narrow">
  <div class="screen" data-screen="setup">
    {#if store.loadError}
      <ErrorState error={store.loadError} title={t('rectify.setup.loadFailed')} />
    {:else if !settings}
      <Skeleton lines={6} />
    {:else}
      <section class="part" aria-labelledby="range-h">
        <h2 id="range-h">{t('rectify.setup.range.title')}</h2>
        <p class="meta">{t('rectify.setup.range.lead', { from: SPAN.from, to: SPAN.to })}</p>
        <RangeField range={settings.range} onchange={(range) => store.patchSettings({ range })} />
      </section>

      <section class="part" aria-labelledby="places-h">
        <h2 id="places-h">{t('rectify.setup.places.title')}</h2>
        <p class="meta">{t('rectify.setup.places.lead', { n: RECTIFY_LIMITS.max_places })}</p>
        <PlacesField places={settings.places} onchange={(places) => store.patchSettings({ places })} />
      </section>

      <section class="part" aria-labelledby="gender-h">
        <h2 id="gender-h">{t('rectify.setup.gender.title')}</h2>
        <Segmented
          label={t('rectify.setup.gender.title')}
          hideLabel
          options={[
            { value: 'female', label: t('rectify.setup.gender.female') },
            { value: 'male', label: t('rectify.setup.gender.male') },
            { value: 'unknown', label: t('rectify.setup.gender.unknown') },
          ]}
          value={settings.gender}
          onchange={(gender) => store.patchSettings({ gender })}
        />
        <p class="meta">{t('rectify.setup.gender.hint')}</p>
      </section>

      <section class="part" aria-labelledby="civil-h">
        <h2 id="civil-h">{t('rectify.setup.civil.title')}</h2>
        <CivilField
          civil={settings.civil}
          hasPlace={settings.places.length > 0}
          onchange={(civil) => store.patchSettings({ civil })}
        />
      </section>

      <section class="part" aria-labelledby="schools-h">
        <h2 id="schools-h">{t('rectify.setup.schools.title')}</h2>
        <SchoolsField
          schools={settings.schools}
          {pack}
          {packState}
          onchange={(schools) => store.patchSettings({ schools })}
        />
      </section>

      <section class="part" aria-labelledby="runner-h">
        <h2 id="runner-h">{t('rectify.setup.runner.title')}</h2>
        <Select
          label={t('rectify.setup.runner.label')}
          hint={t('rectify.setup.runner.hint')}
          options={runnerOptions}
          value={choiceOfOrder(settings.runner_order)}
          onchange={(e) => store.patchSettings({ runner_order: [...ORDER_OF[e.currentTarget.value as RunnerChoice]] })}
        />
        {#if server && !server.available && orderUsesServer}
          <p class="meta" role="status">
            {server.operator_enabled ? t('rectify.setup.runner.offPerson') : t('rectify.setup.runner.offOperator')}
          </p>
        {/if}
      </section>

      <div class="part">
        <SoftToggle
          {settings}
          {pack}
          dated={pack && store.case
            ? datedEvents(store.case.answers, pack, settings.ignored_answers).length
            : undefined}
          onchange={(soft) => store.patchSettings({ soft })}
        />
      </div>
    {/if}
  </div>
</Page>

<style>
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding-block-end: var(--sp-6);
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  @media (max-width: 30rem) {
    .part {
      padding-inline: var(--sp-2);
    }
  }
  h2 {
    margin: 0;
    font-size: var(--fs-lg, 1.125rem);
  }
  p {
    margin: 0;
  }
</style>
