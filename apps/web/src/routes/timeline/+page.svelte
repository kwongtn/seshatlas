<script lang="ts">
  // Timeline (SPEC §8.4, §8.5): every reading, newest first, filtered by the URL query; a year
  // calendar; saved filters; the daily-card streak when the person turned it on in Settings.
  import type { ReadingFilter } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import CalendarHeatmap from '#lib/browse/CalendarHeatmap.svelte';
  import { currentStreak, shiftDate, todayIn, weekday } from '#lib/browse/calendar.js';
  import FilterPanel from '#lib/browse/FilterPanel.svelte';
  import {
    dayRange,
    filterChips,
    isEmptyFilter,
    readTimelineQuery,
    type Sort,
    selectedDay,
    timelineHref,
    timelineSearch,
  } from '#lib/browse/filters.js';
  import ReadingList from '#lib/browse/ReadingList.svelte';
  import Button from '#lib/components/Button.svelte';
  import Chip from '#lib/components/Chip.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import IconButton from '#lib/components/IconButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import Select from '#lib/components/Select.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { settings } from '#lib/settings.svelte.js';
  import { toasts, toastUndo } from '#lib/toast.svelte.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  void settings.load().catch(() => {});

  const tz = $derived(settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const query = $derived(readTimelineQuery(new URLSearchParams(page.url.search)));
  const filter = $derived(query.filter);
  const sort = $derived(query.sort);
  const filtered = $derived(!isEmptyFilter(filter));

  const list = resource((signal) =>
    call('GET /api/readings', { query: { ...filter, sort }, signal }),
  );
  const decks = resource((signal) => call('GET /api/decks', { signal }));
  const spreads = resource((signal) => call('GET /api/spreads', { signal }));
  // May answer 503 until the server has tags; the filter then takes typed tags only.
  const tags = resource((signal) => call('GET /api/tags', { signal }));
  const deckRef = $derived(
    settings.current?.default_deck_id ?? decks.data?.find((d) => d.latest)?.id ?? null,
  );
  const deck = resource((signal) =>
    deckRef
      ? call('GET /api/decks/:ref', { params: { ref: deckRef }, signal })
      : Promise.resolve(null),
  );

  // A year: 52 whole weeks before this one, from a Monday (at most 370 days; the route allows 400).
  const today = $derived(todayIn(tz));
  const calFrom = $derived(shiftDate(today, -(7 * 52 + weekday(today))));
  const calendar = resource((signal) =>
    call('GET /api/calendar', { query: { from: calFrom, to: shiftDate(today, 1) }, signal }),
  );
  const showStreaks = $derived(settings.current?.show_streaks === true);
  const daily = resource((signal) =>
    showStreaks
      ? call('GET /api/calendar', {
          query: { from: shiftDate(today, -398), to: shiftDate(today, 1), kind: ['daily_draw'] },
          signal,
        })
      : Promise.resolve(null),
  );
  const streak = $derived(daily.data ? currentStreak(daily.data.days, today) : null);

  const chips = $derived(
    filterChips(filter, {
      tz,
      card: (k) => deck.data?.cards.find((c) => c.canonical === k || c.card_ref === k)?.name,
      deck: (id) => decks.data?.find((d) => d.id === id)?.name,
      spread: (id) => spreads.data?.find((s) => s.id === id)?.name,
      orientation: (k) => deck.data?.orientation_labels[k],
    }),
  );
  const day = $derived(selectedDay(filter, tz));
  const saved = $derived(settings.current?.saved_filters ?? []);
  const current = $derived(timelineSearch(filter));

  let panelOpen = $state(false);

  function show(next: ReadingFilter, nextSort: Sort = sort) {
    return goto(timelineHref(next, nextSort), { reset: false });
  }

  async function removeChip(next: ReadingFilter) {
    await show(next);
    await tick();
    document.getElementById('timeline-filters')?.focus();
  }

  function chooseDay(date: string) {
    const { from: _f, to: _t, ...rest } = filter;
    void show(date === day ? rest : { ...rest, ...dayRange(date, tz) });
  }

  // Saved filters (settings.saved_filters, whole-document PUT).
  let saveOpen = $state(false);
  let saveName = $state('');
  let saveError = $state<string | undefined>();
  let saveFailure = $state<unknown>(null);
  let saving = $state(false);

  function openSave() {
    saveName = '';
    saveError = undefined;
    saveFailure = null;
    saveOpen = true;
  }

  async function saveFilter(e: SubmitEvent) {
    e.preventDefault();
    const s = settings.current;
    const name = saveName.trim();
    saveError = !name
      ? t('browse.saved.nameRequired')
      : saved.some((f) => f.name === name)
        ? t('browse.saved.nameTaken')
        : undefined;
    if (saveError || !s) return;
    saving = true;
    saveFailure = null;
    try {
      await settings.save(
        settings.toInput({ ...s, saved_filters: [...s.saved_filters, { name, filter }] }),
      );
      saveOpen = false;
      toasts.show(t('browse.saved.done', { name }), { tone: 'success' });
    } catch (err) {
      saveFailure = err;
    } finally {
      saving = false;
    }
  }

  async function removeSaved(name: string) {
    const s = settings.current;
    if (!s) return;
    const before = s.saved_filters;
    try {
      await settings.save(
        settings.toInput({ ...s, saved_filters: before.filter((f) => f.name !== name) }),
      );
      toastUndo(t('browse.saved.removed', { name }), async () => {
        const now = settings.current;
        if (now) await settings.save(settings.toInput({ ...now, saved_filters: before }));
      });
    } catch {
      toasts.show(t('error.generic'), { tone: 'error' });
    }
  }
</script>

<Page title={t('browse.timeline.title')}>
  {#snippet actions()}
    <Button id="timeline-filters" icon="sliders" onclick={() => (panelOpen = true)}>
      {chips.length ? t('browse.filter.openCount', { count: chips.length }) : t('browse.filter.open')}
    </Button>
    {#if filtered}
      <Button icon="star" variant="ghost" onclick={openSave} disabled={!settings.current}>{t('browse.saved.save')}</Button>
    {/if}
  {/snippet}

  {#if saved.length}
    <section class="band" aria-labelledby="saved-h">
      <Titled term="app:saved-filter">
        <h2 id="saved-h" class="band-h">{t('browse.saved.title')}</h2>
      </Titled>
      <ul class="cluster plain">
        {#each saved as sf (sf.name)}
          <li class="saved">
            <Chip href={timelineHref(sf.filter)} label={sf.name} icon="star" tone={timelineSearch(sf.filter) === current ? 'accent' : 'neutral'} />
            <IconButton icon="close" size="sm" label={t('browse.saved.remove', { name: sf.name })} onclick={() => removeSaved(sf.name)} />
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if chips.length}
    <section class="band" aria-labelledby="active-h">
      <h2 id="active-h" class="band-h">{t('browse.filter.active')}</h2>
      <ul class="cluster plain">
        {#each chips as chip (chip.id)}
          <li><Chip label={chip.label} onremove={() => removeChip(chip.without)} /></li>
        {/each}
        <li><Button size="sm" variant="ghost" href={resolve('/timeline')}>{t('browse.filter.clearAll')}</Button></li>
      </ul>
    </section>
  {/if}

  {#if showStreaks && streak !== null}
    <p class="streak" role="status"><strong class="serif">{t('browse.streak', { count: streak })}</strong></p>
  {/if}

  <section class="calendar" aria-labelledby="cal-h">
    <h2 id="cal-h" class="section-h">{t('browse.heatmap.title')}</h2>
    {#if calendar.error}
      <ErrorState error={calendar.error} onretry={calendar.retry} compact />
    {:else if calendar.data}
      <CalendarHeatmap
        days={calendar.data.days}
        from={calFrom}
        to={today}
        selected={day}
        label={t('browse.heatmap.label')}
        onchoose={chooseDay}
      />
    {:else}
      <Skeleton height="10rem" />
    {/if}
  </section>

  <section class="readings" aria-labelledby="readings-h" aria-busy={list.loading}>
    <div class="readings-head">
      <h2 id="readings-h" class="section-h">{t('browse.timeline.readings')}</h2>
      <div class="sort">
        <Select
          label={t('browse.sort.label')}
          value={sort}
          options={[
            { value: 'occurred_desc', label: t('browse.sort.newest') },
            { value: 'occurred_asc', label: t('browse.sort.oldest') },
            ...(filter.q ? [{ value: 'relevance' as const, label: t('browse.sort.relevance') }] : []),
          ]}
          onchange={(e) => show(filter, e.currentTarget.value as Sort)}
        />
      </div>
    </div>
    {#if list.error}
      <ErrorState error={list.error} onretry={list.retry} />
    {:else if list.data}
      {#if list.data.items.length === 0}
        {#if filtered}
          <EmptyState title={t('browse.timeline.noMatch')} body={t('browse.timeline.noMatchBody')} icon="search">
            {#snippet actions()}<Button href={resolve('/timeline')}>{t('browse.filter.clearAll')}</Button>{/snippet}
          </EmptyState>
        {:else}
          <EmptyState title={t('browse.timeline.empty')} body={t('browse.timeline.emptyBody')} icon="list">
            {#snippet actions()}<Button variant="primary" icon="plus" href={resolve('/readings/new')}>{t('nav.new')}</Button>{/snippet}
          </EmptyState>
        {/if}
      {:else}
        <ReadingList
          first={list.data}
          more={(cursor) => call('GET /api/readings', { query: { ...filter, sort, cursor } })}
          group={sort !== 'relevance'}
          level={sort === 'relevance' ? 3 : 4}
        />
      {/if}
    {:else}
      <Skeleton lines={6} />
    {/if}
  </section>
</Page>

<FilterPanel
  bind:open={panelOpen}
  {filter}
  {tz}
  decks={decks.data}
  spreads={spreads.data}
  deck={deck.data}
  tags={tags.data}
  tagsFailed={!!tags.error}
  onapply={(next) => show(next)}
/>

<Dialog bind:open={saveOpen} title={t('browse.saved.saveTitle')} description={t('browse.saved.saveHint')} size="sm">
  <form id="save-filter" onsubmit={saveFilter} novalidate>
    <TextInput label={t('browse.saved.name')} bind:value={saveName} error={saveError} maxlength={80} autocomplete="off" />
    {#if saveFailure}<ErrorState error={saveFailure} compact />{/if}
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (saveOpen = false)}>{t('common.cancel')}</Button>
    <Button variant="primary" type="submit" form="save-filter" loading={saving}>{t('common.save')}</Button>
  {/snippet}
</Dialog>

<style>
  .band {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .band-h {
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-muted);
  }
  .plain {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .saved {
    display: inline-flex;
    align-items: center;
  }
  .streak {
    margin-bottom: var(--sp-4);
    padding: var(--sp-3) var(--sp-4);
    border-left: 3px solid var(--c-accent);
    background: var(--c-paper-raised);
    border-radius: var(--r-sm);
  }
  .section-h {
    font-size: var(--fs-lg);
  }
  .calendar {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin-bottom: var(--sp-6);
  }
  .readings[aria-busy='true'] {
    opacity: 0.7;
  }
  .readings-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--sp-3);
    margin-bottom: var(--sp-2);
  }
  .sort {
    min-width: 12rem;
  }
</style>
