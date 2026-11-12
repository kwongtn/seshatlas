<script lang="ts">
  // Adopt a window (plan 6.9, ADR-0108): states exactly what will be written into the person's birth data, lets the person pick a
  // time inside the window (default: the middle, rounded to 5 minutes), asks for a typed code before a documented value is replaced,
  // then shows the result with Restore. Nothing is written until the button at the bottom is pressed (P10). The caller (the
  // candidates screen) passes the window and the places of the case, and reloads the case store from `onadopted` / `onrestored`:
  // the server changed the case status.
  import {
    type AdoptResult,
    type AdoptUndoResult,
    defaultAdoptTime,
    type EntityView,
    epochMs,
    isAppError,
    isDocumentedBirth,
    type Place,
    shortId,
    toOffsetTimestamp,
    zonedTimestamp,
  } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { call } from '../../api/client.svelte.js';
  import Button from '../../components/Button.svelte';
  import Dialog from '../../components/Dialog.svelte';
  import Select from '../../components/Select.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { errorMessage } from '../../errors.js';
  import { formatWhen, loadArea, type MessageKey, t } from '../../i18n/index.svelte.js';
  import { settings } from '../../settings.svelte.js';
  import AdoptRestore from './AdoptRestore.svelte';
  import { adoptPlan, placeLine } from './adopt.js';

  interface Props {
    open: boolean;
    caseId: string;
    /** `case.entity_id`; null: the case is not linked to a person and the dialog says so. */
    entityId: string | null;
    /** The window to adopt from, in epoch ms, `[start, end)`. */
    window: { start: number; end: number };
    /** `case.settings.places`: the places that can be ticked. */
    places: readonly Place[];
    onadopted?: (result: AdoptResult) => void;
    onrestored?: (result: AdoptUndoResult) => void;
    onclose?: () => void;
  }
  let {
    open = $bindable(),
    caseId,
    entityId,
    window: span,
    places,
    onadopted,
    onrestored,
    onclose,
  }: Props = $props();

  const uid = $props.id();
  const formId = `adopt-form-${uid}`;
  const wStart = $derived(span.start);
  const wEnd = $derived(span.end);
  // `entityId` is a getter over the case: read directly in the open effect, every reload of the case would re-run it and wipe the
  // result view. A derived only notifies when the id itself changes.
  const entity = $derived(entityId);

  let ready = $state(false);
  void loadArea('rectifyAdopt').finally(() => (ready = true));
  void settings.load().catch(() => {});
  const ownerTz = $derived(settings.current?.tz ?? null);
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  let person = $state.raw<EntityView | null>(null);
  let loadFailed = $state(false);
  let placeId = $state('');
  let writeTz = $state(false);
  let writeLocation = $state(false);
  let dateIn = $state('');
  let timeIn = $state('');
  let typed = $state('');
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let result = $state.raw<AdoptResult | null>(null);
  // The zone the date and time fields are shown in; when it changes the same instant is shown in the new one.
  let shownTz: string | null = null;
  // The form arrives after the dialog opens: the first field takes the focus once.
  let dateEl = $state<HTMLInputElement>();
  let focused = false;
  $effect(() => {
    if (dateEl && !focused) {
      focused = true;
      dateEl.focus();
    }
  });

  // Every opening starts clean and reads the person again.
  $effect(() => {
    if (!open) return;
    const id = entity;
    void wStart;
    void wEnd;
    untrack(() => {
      person = null;
      loadFailed = false;
      result = null;
      failure = null;
      typed = '';
      writeTz = false;
      writeLocation = false;
      placeId = places[0]?.id ?? '';
      shownTz = null;
      focused = false;
    });
    if (!id) return;
    const ctl = new AbortController();
    call('GET /api/entities/:id', { params: { id }, query: { limit: 1 }, signal: ctl.signal }).then(
      (d) => {
        person = d.entity;
      },
      () => {
        if (!ctl.signal.aborted) loadFailed = true;
      },
    );
    return () => ctl.abort();
  });

  const previous = $derived(person?.birth ?? null);
  const documented = $derived(isDocumentedBirth(previous));
  const code = $derived(entityId ? shortId(entityId) : '');
  const place = $derived(places.find((p) => p.id === placeId) ?? places[0] ?? null);
  const date = $derived(toOffsetTimestamp(Date.now(), ownerTz ?? browserTz).slice(0, 10));
  const choice = $derived({
    caseId,
    window: { start: wStart, end: wEnd },
    previous,
    place,
    writeTz,
    writeLocation,
    ownerTz,
    date,
  });
  const tz = $derived(adoptPlan({ ...choice, at: null }).tz);

  /** The instant of a typed date and time in `zone`, or null while either is incomplete or not a real wall time. */
  function instantOf(d: string, time: string, zone: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}(:\d{2})?$/.test(time)) return null;
    try {
      return epochMs(zonedTimestamp(`${d}T${time}`, zone));
    } catch {
      return null;
    }
  }

  // The default time once the zone is known; a changed zone keeps the instant and moves the fields.
  $effect(() => {
    const zone = tz;
    if (!zone || !person) return;
    untrack(() => {
      const ms =
        shownTz === null
          ? defaultAdoptTime({ start: wStart, end: wEnd })
          : shownTz === zone
            ? null
            : instantOf(dateIn, timeIn, shownTz);
      shownTz = zone;
      if (ms === null) return;
      const wall = toOffsetTimestamp(ms, zone);
      dateIn = wall.slice(0, 10);
      const hms = wall.slice(11, 19);
      timeIn = hms.endsWith(':00') ? hms.slice(0, 5) : hms;
    });
  });

  const at = $derived(tz ? instantOf(dateIn, timeIn, tz) : null);
  const inside = $derived(at !== null && wStart <= at && at < wEnd);
  const plan = $derived(adoptPlan({ ...choice, at }));
  const fmt = (ms: number) => formatWhen(toOffsetTimestamp(ms, tz ?? 'UTC'), tz ?? 'UTC');
  const timeError = $derived(
    at === null
      ? t('rectify.adopt.timeInvalid')
      : inside
        ? undefined
        : t('rectify.adopt.timeOutside', { from: fmt(wStart), to: fmt(wEnd) }),
  );
  const matches = $derived(typed.trim().toLowerCase() === code);
  const canAdopt = $derived(
    !!person && !!tz && at !== null && inside && (!documented || matches) && !busy,
  );
  const findings = $derived(isAppError(failure) ? failure.errors.map((e) => e.code) : []);
  const submitError = $derived(
    !failure || findings.includes('CONFIRM_MISMATCH')
      ? undefined
      : findings.includes('BIRTH_TIME_OUTSIDE_WINDOW')
        ? t('rectify.adopt.timeOutside', { from: fmt(wStart), to: fmt(wEnd) })
        : errorMessage(failure),
  );

  const placeName = (p: Place) =>
    p.name ?? t('rectify.adopt.placeUnnamed', { n: places.indexOf(p) + 1 });
  const whenOf = (b: { datetime: string; tz: string; time_known: string }) =>
    `${formatWhen(
      b.datetime,
      b.tz,
      b.time_known === 'date_only' || b.time_known === 'unknown'
        ? { dateStyle: 'long' }
        : { dateStyle: 'long', timeStyle: 'medium' },
    )} (${b.tz})`;
  const known = (k: string) => t(`rectify.adopt.tk.${k}` as MessageKey);

  async function adopt(e?: SubmitEvent) {
    e?.preventDefault();
    if (!canAdopt || !plan.datetime) return;
    busy = true;
    failure = null;
    try {
      result = await call('POST /api/rectify/cases/:id/adopt', {
        params: { id: caseId },
        body: {
          window: { start: wStart, end: wEnd },
          birth_time: plan.datetime,
          write_tz: writeTz && place !== null,
          write_location: writeLocation && place !== null,
          place_id: (writeTz || writeLocation) && place ? place.id : null,
          ...(documented ? { confirm_replace: typed.trim() } : {}),
        },
      });
      onadopted?.(result);
    } catch (err) {
      failure = err;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  bind:open
  title={ready ? t('rectify.adopt.title') : ''}
  size="lg"
  initialFocus=".body input"
  onclose={() => onclose?.()}
>
  {#snippet children()}
    {#if !ready}
      <p class="meta">&nbsp;</p>
    {:else if result}
      <div class="stack" aria-live="polite">
        <p class="done">{t('rectify.adopt.done', { name: person?.name ?? '', when: whenOf(result.birth) })}</p>
        {#if result.birth.source}<p class="meta">{t('rectify.adopt.doneSource', { source: result.birth.source })}</p>{/if}
        <p class="meta">{t('rectify.adopt.kept')}</p>
        <AdoptRestore {caseId} {onrestored} />
      </div>
    {:else if !entityId}
      <p>{t('rectify.adopt.noPerson')}</p>
    {:else if loadFailed}
      <p class="error" role="alert">{t('rectify.adopt.loadFailed')}</p>
    {:else if !person || !tz}
      <p class="meta" role="status">{t('rectify.adopt.loading')}</p>
    {:else}
      <form id={formId} class="stack" novalidate onsubmit={adopt}>
        <p>{t('rectify.adopt.intro', { name: person.name })}</p>

        <fieldset class="group">
          <legend>{t('rectify.adopt.when')}</legend>
          <p class="meta">{t('rectify.adopt.windowValue', { from: fmt(wStart), to: fmt(wEnd), tz })}</p>
          <div class="row">
            <TextInput type="date" label={t('rectify.adopt.date')} bind:value={dateIn} bind:element={dateEl} />
            <TextInput type="time" label={t('rectify.adopt.time')} bind:value={timeIn} error={timeError} />
          </div>
          <p class="meta">{t('rectify.adopt.timeNote')}</p>
        </fieldset>

        <fieldset class="group">
          <legend>{t('rectify.adopt.placeTitle')}</legend>
          {#if places.length === 0}
            <p class="meta">{t('rectify.adopt.noPlace')}</p>
          {:else}
            {#if places.length > 1}
              <Select
                label={t('rectify.adopt.placePick')}
                options={places.map((p) => ({ value: p.id, label: `${placeName(p)} (${p.tz})` }))}
                bind:value={placeId}
              />
            {/if}
            {#if place}
              <div class="check">
                <input id="adopt-tz-{uid}" type="checkbox" aria-describedby="adopt-tz-{uid}-d" bind:checked={writeTz} />
                <label for="adopt-tz-{uid}">{t('rectify.adopt.writeTz', { tz: place.tz })}</label>
                <p id="adopt-tz-{uid}-d" class="desc">{t('rectify.adopt.writeTzHint')}</p>
              </div>
              <div class="check">
                <input id="adopt-loc-{uid}" type="checkbox" aria-describedby="adopt-loc-{uid}-d" bind:checked={writeLocation} />
                <label for="adopt-loc-{uid}">{t('rectify.adopt.writeLocation')}: {placeLine(place)}</label>
                <p id="adopt-loc-{uid}-d" class="desc">{t('rectify.adopt.writeLocationHint')}</p>
              </div>
            {/if}
          {/if}
        </fieldset>

        <section class="panel" aria-labelledby="adopt-now-{uid}">
          <h3 id="adopt-now-{uid}">{t('rectify.adopt.current')}</h3>
          {#if !previous}
            <p>{t('rectify.adopt.currentNone')}</p>
          {:else}
            <ul>
              <li>{t('rectify.adopt.currentValue', { when: whenOf(previous), known: known(previous.time_known) })}</li>
              {#if previous.reliability}<li>{t('rectify.adopt.currentGrade', { grade: previous.reliability })}</li>{/if}
              {#if previous.source}<li>{t('rectify.adopt.w.source', { source: previous.source })}</li>{/if}
            </ul>
          {/if}
          {#if documented}
            <p class="warning">
              {t('rectify.adopt.documented')}
              {#if previous?.time_known === 'exact'}{t('rectify.adopt.documentedExact')}{/if}
              {#if previous?.reliability === 'AA' || previous?.reliability === 'A'}
                {t('rectify.adopt.documentedGrade', { grade: previous.reliability })}
              {/if}
            </p>
          {/if}
        </section>

        <section class="panel" aria-labelledby="adopt-writes-{uid}">
          <h3 id="adopt-writes-{uid}">{t('rectify.adopt.writes')}</h3>
          <ul>
            <li>{t('rectify.adopt.w.datetime', { when: plan.datetime ?? '' })}</li>
            <li>{t(`rectify.adopt.w.tz.${plan.tzFrom}`, { tz })}</li>
            <li>
              {#if plan.location}
                {t(`rectify.adopt.w.location.${plan.locationFrom as 'place' | 'kept'}`, { place: placeLine(plan.location) })}
              {:else}
                {t('rectify.adopt.w.location.none')}
              {/if}
            </li>
            <li>{t('rectify.adopt.w.timeKnown')}</li>
            <li>{t('rectify.adopt.w.reliability')}</li>
            <li>{t('rectify.adopt.w.source', { source: plan.source })}</li>
          </ul>
          <p class="meta">{t('rectify.adopt.kept')}</p>
        </section>

        {#if documented}
          <p class="code-line">{t('rectify.adopt.codeLead')} <code>{code}</code></p>
          <TextInput
            label={t('rectify.adopt.confirm')}
            bind:value={typed}
            error={findings.includes('CONFIRM_MISMATCH') ? t('rectify.adopt.mismatch') : undefined}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
          />
        {/if}
        {#if submitError}<p class="error" role="alert">{submitError}</p>{/if}
      </form>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if result}
      <Button variant="primary" onclick={() => (open = false)}>{t('common.close')}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
      {#if person && tz && entityId}
        <Button type="submit" form={formId} variant={documented ? 'danger' : 'primary'} disabled={!canAdopt} loading={busy}>
          {documented ? t('rectify.adopt.submitReplace') : t('rectify.adopt.submit')}
        </Button>
      {/if}
    {/if}
  {/snippet}
</Dialog>

<style>
  .row {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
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
  /* Narrow: the nested box gives its width back to the fields (200% text), and a long zone name wraps instead of running off. */
  @media (max-width: 30rem) {
    .group {
      padding-inline: 0;
      border-inline: 0;
      border-radius: 0;
    }
  }
  form {
    overflow-wrap: anywhere;
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  h3 {
    font-size: var(--fs-md);
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
    overflow-wrap: anywhere;
  }
  .check {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: var(--sp-3);
    row-gap: var(--sp-1);
    align-items: start;
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    margin: 0.15rem 0 0;
    accent-color: var(--c-accent);
  }
  .check label {
    font-weight: var(--fw-medium);
  }
  .desc {
    grid-column: 2;
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .warning {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  .code-line code {
    padding: 0.1em 0.4em;
    border-radius: var(--r-sm);
    background: var(--c-paper-sunken);
    font-family: var(--font-mono);
    font-size: var(--fs-md);
    letter-spacing: 0.04em;
  }
  .done {
    font-weight: var(--fw-medium);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
