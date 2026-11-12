<script lang="ts">
  // Up to five places the birth may have happened at (plan 3.1, 8). A place is typed: a name, a latitude, a longitude and the time zone
  // the place had then. Nothing is looked up. The rows are drafts: the places are saved together, and only when every row is whole, so a
  // half-typed row never replaces a saved place.
  import { type Place, RECTIFY_LIMITS } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import Button from '../../components/Button.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import TimeZoneField from '../../components/TimeZoneField.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { draftOfPlace, freePlaceId, type PlaceDraft, placeOfDraft, samePlaces } from './setup.js';

  interface Props {
    places: readonly Place[];
    onchange: (places: Place[]) => void;
  }
  let { places, onchange }: Props = $props();

  // The rows start from the saved places and are the person's drafts from then on.
  let rows = $state<PlaceDraft[]>(untrack(() => places.map(draftOfPlace)));
  /** Rows the person has edited: only they show their errors (a row just added is not shouted at). */
  let edited = $state<Record<string, boolean>>({});

  const checks = $derived(rows.map(placeOfDraft));
  const allWhole = $derived(checks.every((c) => 'place' in c));

  $effect(() => {
    if (!allWhole) return;
    const next = checks.flatMap((c) => ('place' in c ? [c.place] : []));
    untrack(() => {
      if (!samePlaces(next, places)) onchange(next);
    });
  });

  function add() {
    const id = freePlaceId(rows.map((r) => r.id));
    if (id) rows.push({ id, name: '', lat: null, lon: null, tz: '' });
  }
  function remove(id: string) {
    rows = rows.filter((r) => r.id !== id);
  }
  const mark = (id: string) => () => {
    edited[id] = true;
  };
  const badOf = (i: number) => {
    const c = checks[i];
    return c && 'bad' in c && edited[rows[i]?.id ?? ''] ? c.bad : undefined;
  };
</script>

<div class="places">
  {#if rows.length === 0}<p class="meta">{t('rectify.setup.places.none')}</p>{/if}

  {#each rows as row, i (row.id)}
    {@const bad = badOf(i)}
    <fieldset class="group">
      <legend>{t('rectify.setup.places.item', { n: i + 1 })}</legend>
      <TextInput
        label={t('rectify.setup.places.name')}
        optional
        maxlength={100}
        oninput={mark(row.id)}
        bind:value={row.name}
      />
      <div class="pair">
        <TextInput
          type="number"
          step="any"
          min={-90}
          max={90}
          label={t('rectify.setup.places.lat')}
          hint={t('rectify.setup.places.latHint')}
          error={bad?.has('lat') ? t('rectify.setup.places.errLat') : undefined}
          oninput={mark(row.id)}
          bind:value={row.lat}
        />
        <TextInput
          type="number"
          step="any"
          min={-180}
          max={180}
          label={t('rectify.setup.places.lon')}
          hint={t('rectify.setup.places.lonHint')}
          error={bad?.has('lon') ? t('rectify.setup.places.errLon') : undefined}
          oninput={mark(row.id)}
          bind:value={row.lon}
        />
      </div>
      <TimeZoneField
        label={t('rectify.setup.places.tz')}
        hint={t('rectify.setup.places.tzHint')}
        error={bad?.has('tz') ? t('rectify.setup.places.errTz') : undefined}
        onchange={mark(row.id)}
        bind:value={row.tz}
      />
      <div>
        <Button
          size="sm"
          variant="ghost"
          icon="trash"
          aria-label={t('rectify.setup.places.remove', { n: i + 1 })}
          onclick={() => remove(row.id)}
        >
          {t('rectify.setup.places.removeShort')}
        </Button>
      </div>
    </fieldset>
  {/each}

  {#if !allWhole}<p class="pending" role="status">{t('rectify.setup.places.pending')}</p>{/if}

  <div>
    <Button size="sm" icon="plus" disabled={rows.length >= RECTIFY_LIMITS.max_places} onclick={add}>
      {t('rectify.setup.places.add')}
    </Button>
    {#if rows.length >= RECTIFY_LIMITS.max_places}
      <p class="meta">{t('rectify.setup.places.max', { n: RECTIFY_LIMITS.max_places })}</p>
    {/if}
  </div>
</div>

<style>
  .places {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .places p {
    margin: 0;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: var(--sp-3) var(--sp-4) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .group legend {
    padding: 0 var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  /* Narrow: nested boxes give their width back (a time zone name at 200% text is about 320 px wide). */
  @media (max-width: 30rem) {
    .group {
      padding-inline: 0;
      border-inline: 0;
      border-radius: 0;
    }
  }
  .pair {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
  }
  .pending {
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-warning);
    background: var(--c-warning-soft);
    border-radius: var(--r-md);
  }
</style>
