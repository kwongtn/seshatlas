<script lang="ts">
  // The pillar conventions to try (contracts 4.4): presets from the active rectification pack, each three plain choices (late 子时, true
  // solar time, where the year turns). Each ticked school is a variant of the search. What is saved is the three conventions, and the
  // line under a ticked school always shows the values this case holds, which may differ from a pack that changed since.
  import {
    effectiveLocaleChain,
    type QuestionPack,
    resolveI18n,
    type SchoolConventions,
    type SchoolVariant,
  } from '@seshatlas/core';
  import { i18n, t } from '../../i18n/index.svelte.js';
  import { SCHOOLS_MAX, toggleSchool } from './setup.js';

  interface Props {
    schools: readonly SchoolVariant[];
    /** null until it arrives, or when none is installed. */
    pack: QuestionPack | null;
    packState: 'loading' | 'ready' | 'failed';
    onchange: (schools: SchoolVariant[]) => void;
  }
  let { schools, pack, packState, onchange }: Props = $props();

  const uid = $props.id();
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const presets = $derived(pack?.schools ?? []);
  const customs = $derived(schools.filter((s) => !presets.some((p) => p.id === s.id)));
  const only = $derived(schools.length === 1);
  const full = $derived(schools.length >= SCHOOLS_MAX);

  const held = (id: string) => schools.find((s) => s.id === id);
  const conventions = (c: SchoolConventions) =>
    t('rectify.setup.schools.conventions', {
      zi: t(c.late_zi_next_day ? 'rectify.setup.schools.zi.next' : 'rectify.setup.schools.zi.same'),
      solar: t(
        c.true_solar_time
          ? 'rectify.setup.schools.solar.true'
          : 'rectify.setup.schools.solar.clock',
      ),
      year: t(
        c.year_divide === 'lichun'
          ? 'rectify.setup.schools.year.lichun'
          : 'rectify.setup.schools.year.newYear',
      ),
    });
</script>

<fieldset class="schools">
  <legend class="visually-hidden">{t('rectify.setup.schools.title')}</legend>
  <p class="meta">{t('rectify.setup.schools.lead')}</p>
  {#if packState === 'ready' && !pack}
    <p class="meta">{t('rectify.setup.schools.noPack')}</p>
  {:else if packState === 'failed'}
    <p class="meta" role="status">{t('rectify.setup.schools.packFailed')}</p>
  {/if}

  {#each presets as p (p.id)}
    {@const mine = held(p.id)}
    <div class="school">
      <label class="check">
        <input
          type="checkbox"
          checked={!!mine}
          disabled={(!!mine && only) || (!mine && full)}
          aria-describedby="conv-{uid}-{p.id}"
          onchange={(e) => onchange(toggleSchool(schools, presets, p.id, e.currentTarget.checked))}
        />
        <span>{resolveI18n(p.name, chain) ?? p.id}</span>
      </label>
      <p class="meta" id="conv-{uid}-{p.id}">{conventions(mine ?? p.conventions)}</p>
    </div>
  {/each}

  {#each customs as s (s.id)}
    <div class="school">
      <label class="check">
        <input
          type="checkbox"
          checked
          disabled={only}
          aria-describedby="conv-{uid}-{s.id}"
          onchange={() => onchange(toggleSchool(schools, presets, s.id, false))}
        />
        <span>{s.label ?? s.id}</span>
      </label>
      <p class="meta" id="conv-{uid}-{s.id}">
        {t('rectify.setup.schools.custom')}. {conventions(s)}
      </p>
    </div>
  {/each}

  {#if only}<p class="meta">{t('rectify.setup.schools.last')}</p>{/if}
  {#if full}<p class="meta">{t('rectify.setup.schools.max', { n: SCHOOLS_MAX })}</p>{/if}
  {#if pack}<p class="meta">{t('rectify.setup.schools.source', { name: resolveI18n(pack.name, chain) ?? pack.ref })}</p>{/if}
</fieldset>

<style>
  .schools {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  p {
    margin: 0;
  }
  .school {
    display: flex;
    flex-direction: column;
  }
  .school .meta {
    padding-inline-start: calc(1.25rem + var(--sp-3));
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
  }
</style>
