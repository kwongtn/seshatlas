<script lang="ts">
  // Enter an I Ching cast by hand (SPEC §7.7). The person casts however they like and types in what
  // came up: how they cast, then six lines from the bottom (6, 7, 8 or 9), and optionally a note.
  // Nothing is preselected, nothing is drawn or suggested (P1). The hexagram appears only once all
  // six lines are set, derived from the pack's tables by core's `describeCast`: primary, relating (only when a
  // line changes) and nuclear (always).
  //
  // Typing the cast instead (IChingTyped) sits between the technique and the lines, open by default, with its explanation in a
  // toggletip beside its label.
  //
  // The person's conventions (Settings, ADR-0161) shape it: which line comes first, what 6 to 9 mean to them (the choices of a
  // line and the keys are translated to the usual stored 6 to 9), and the order and layout of the hexagrams in the preview.
  //
  // Keyboard: Tab reaches the technique group, the typed entry (its (i), the box, then the "Set the lines" button), then each
  // line's group, then the note. On a line's group the arrow keys move within it, as for any radio group; pressing 6, 7, 8 or 9
  // sets that line and moves focus to the next line in the order the person enters them (on the last one focus stays put: the
  // next Tab is the note).
  import { CAST_TECHNIQUES, describeCast, effectiveLocaleChain, storedLine } from '@seshatlas/core';
  import Field from '../components/Field.svelte';
  import TextInput from '../components/TextInput.svelte';
  import Hint from '../help/Hint.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import HexagramFigure from './HexagramFigure.svelte';
  import HexagramSummary from './HexagramSummary.svelte';
  import IChingTyped from './IChingTyped.svelte';
  import {
    isLineValue,
    isYang,
    type LineValue,
    lineChoices,
    NOTE_MAX,
    nameParts,
  } from './iching.js';
  import { ichingPrefs, shownNumber } from './iching-prefs.js';

  interface Props {
    /** Bottom line first; six entries, null = not set. */
    lines: (LineValue | null)[];
    technique: string | null;
    note: string;
    /** The method's data tables; null while loading or unavailable (names are then not shown). */
    methodData: Record<string, unknown> | null;
    /** Messages by field: `cast/technique`, `cast/lines`, `cast/lines/<0-5>`. */
    errors?: Map<string, string> | undefined;
    localeChain?: readonly string[] | undefined;
    disabled?: boolean;
    /** The person tried to continue: unset fields say so. */
    submitted?: boolean;
  }

  const uid = $props.id();
  let {
    lines = $bindable(),
    technique = $bindable(null),
    note = $bindable(''),
    methodData,
    errors,
    localeChain,
    disabled = false,
    submitted = false,
  }: Props = $props();

  const chain = $derived(localeChain ?? effectiveLocaleChain({ ui_locale: i18n.locale }));
  const prefs = $derived(ichingPrefs());
  /** The lines in the order the person enters them: line numbers from the bottom, 0 to 5. */
  const order = $derived(prefs.entry_from === 'top' ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5]);
  const choices = $derived(lineChoices(prefs.changing_lines));
  const six = $derived(Array.from({ length: 6 }, (_, i) => lines[i] ?? null));
  const left = $derived(six.filter((v) => !isLineValue(v)).length);
  const facts = $derived(left === 0 ? describeCast(six, methodData, technique) : null);

  let announcement = $state('');
  const rows = $state<(HTMLElement | undefined)[]>([]);

  function lineLabel(i: number): string {
    return t('iching.lineName', { n: i + 1, pos: i === 0 ? 'bottom' : i === 5 ? 'top' : 'mid' });
  }

  /** "Primary hexagram 6, 讼 Dispute." once all six lines are set and the table knows the hexagram; else nothing. */
  function hexAnnouncement(next: (LineValue | null)[]): string {
    const done = next.some((x) => !isLineValue(x))
      ? null
      : describeCast(next, methodData, technique);
    const n = done ? shownNumber(done.primary) : null;
    if (!done || n === null) return '';
    const p = nameParts(done.primary.name, chain);
    const name = [p.zh, p.gloss].filter(Boolean).join(' ');
    return ` ${t(name ? 'iching.announceHexNamed' : 'iching.announceHex', { n, name })}`;
  }

  /** `v` is the value a cast stores; the words and the number said aloud are the person's own (6 to 9 as they mean them). */
  function setLine(i: number, v: LineValue) {
    const next = six.map((x, k) => (k === i ? v : x));
    lines = next;
    const left = next.filter((x) => !isLineValue(x)).length;
    const shown = choices.find((c) => c.stored === v)?.shown ?? null;
    announcement =
      (shown === null
        ? t('iching.announcePlain', { n: i + 1, name: t('iching.plain', { v }), left })
        : t('iching.announce', { n: i + 1, v: shown, name: t('iching.value', { v }), left })) +
      hexAnnouncement(next);
  }

  /** Six values typed in (`IChingTyped`): they replace all six lines, which the person can still change one by one. */
  function setTyped(next: LineValue[]) {
    lines = next;
    announcement = t('iching.typed.applied') + hexAnnouncement(next);
  }

  function focusRow(i: number) {
    const row = rows[i];
    (
      row?.querySelector<HTMLInputElement>('input:checked') ??
      row?.querySelector<HTMLInputElement>('input')
    )?.focus();
  }

  function onLineKey(e: KeyboardEvent, i: number) {
    if (disabled || e.ctrlKey || e.metaKey || e.altKey) return;
    const v = e.key.length === 1 ? storedLine(Number(e.key), prefs.changing_lines) : null;
    if (v === null) return;
    e.preventDefault();
    setLine(i, v);
    const next = order[order.indexOf(i) + 1];
    if (next !== undefined) focusRow(next);
  }

  /** Whether a choice is the one this line has: under `none` any yin value is the yin choice, so a stored 6 still shows as yin. */
  const isChosen = (c: { stored: LineValue }, value: LineValue | null) =>
    prefs.changing_lines === 'none'
      ? isLineValue(value) && isYang(value) === isYang(c.stored)
      : value === c.stored;

  const techniqueError = $derived(
    errors?.get('cast/technique') ??
      (submitted && !technique ? t('iching.requiredTechnique') : undefined),
  );
  const lineError = (i: number) =>
    errors?.get(`cast/lines/${i}`) ??
    (submitted && !isLineValue(six[i]) ? t('iching.requiredLine') : undefined);
  const changingList = $derived(facts ? facts.changing.join(', ') : '');
</script>

<div class="entry" class:row={prefs.hexagram_flow === 'row'}>
  <div class="inputs">
    <Field as="legend" label={t('iching.technique.label')} error={techniqueError} hint={t('iching.technique.hint')}>
      {#snippet children()}
        <div class="opts">
          {#each CAST_TECHNIQUES as k (k)}
            <label class="opt" class:checked={technique === k}>
              <input
                type="radio"
                name="tech-{uid}"
                value={k}
                checked={technique === k}
                {disabled}
                onchange={() => (technique = k)}
              />
              <span class="words">{t('iching.technique', { technique: k })}</span>
            </label>
          {/each}
        </div>
      {/snippet}
    </Field>

    <IChingTyped {disabled} onapply={setTyped} />

    <Field
      as="legend"
      label={t('iching.lines.label')}
      error={errors?.get('cast/lines')}
      hint={t('iching.lines.hint', { from: prefs.entry_from, mode: prefs.changing_lines })}
    >
      {#snippet children()}
        <div class="rows">
          {#each order as i (i)}
            {@const value = six[i] ?? null}
            <Field as="legend" label={lineLabel(i)} error={lineError(i)}>
              {#snippet children()}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div
                  class="opts values"
                  class:two={choices.length === 2}
                  bind:this={rows[i]}
                  onkeydown={(e) => onLineKey(e, i)}
                >
                  {#each choices as c (c.stored)}
                    <label class="opt" class:checked={isChosen(c, value)}>
                      <input
                        type="radio"
                        name="line-{uid}-{i}"
                        value={c.stored}
                        checked={isChosen(c, value)}
                        {disabled}
                        onchange={() => setLine(i, c.stored)}
                      />
                      <HexagramFigure lines={[c.stored]} size="sm" decorative />
                      {#if c.shown !== null}<span class="num">{c.shown}</span>{/if}
                      <span class="words"
                        >{c.shown === null
                          ? t('iching.plain', { v: c.stored })
                          : t('iching.value', { v: c.stored })}</span
                      >
                    </label>
                  {/each}
                </div>
              {/snippet}
            </Field>
          {/each}
        </div>
      {/snippet}
    </Field>

    <TextInput
      label={t('iching.note.label')}
      hint={t('iching.note.hint')}
      optional
      maxlength={NOTE_MAX}
      bind:value={note}
      {disabled}
    />
  </div>

  <div class="preview" role="group" aria-label={t('iching.preview')}>
    <HexagramFigure lines={six} size="lg" />
    <p class="status">{t('iching.left', { left })}</p>
    {#if facts}
      <p class="changing">{t('iching.changing', { count: facts.changing.length, lines: changingList })} <Hint term="iching:changing-line" /></p>
      {#if methodData}
        <!-- The person's order and layout of 本卦, 之卦 (only when a line changes) and 互卦 (Settings, ADR-0161). -->
        <div class="hexes">
          {#each prefs.hexagram_sequence as part (part)}
            {#if part === 'primary'}
              <HexagramSummary
                hex={facts.primary}
                title={t('hexagram.primary')}
                figure={six}
                {methodData}
                localeChain={chain}
                help="iching:primary-hexagram"
              />
            {:else if part === 'relating' && facts.changing.length}
              <HexagramSummary
                hex={facts.relating}
                title={t('hexagram.relating')}
                {methodData}
                localeChain={chain}
                help="iching:relating-hexagram"
              />
            {:else if part === 'nuclear'}
              <HexagramSummary
                hex={facts.nuclear}
                title={t('hexagram.nuclear')}
                {methodData}
                localeChain={chain}
              />
            {/if}
          {/each}
        </div>
      {:else}
        <p class="quiet">{t('iching.noTable')}</p>
      {/if}
    {:else}
      <p class="quiet">{t('iching.partial')}</p>
    {/if}
  </div>

  <p class="visually-hidden" role="status" aria-live="polite">{announcement}</p>
</div>

<style>
  .entry {
    display: grid;
    gap: var(--sp-5);
    min-width: 0;
  }
  /* On a phone the hexagram forming is shown above the six lines, not below them. It holds nothing
     focusable, so the keyboard order (technique, lines, note) is unchanged. */
  .preview {
    order: -1;
  }
  @media (min-width: 52rem) {
    .entry {
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem);
      align-items: start;
    }
    .preview {
      order: 0;
    }
  }
  /* Sticky only when the whole preview (three hexagrams, about 50rem) fits the window: a taller one would hide its lower part. */
  @media (min-width: 52rem) and (min-height: 54rem) {
    .entry:not(.row) .preview {
      position: sticky;
      top: var(--sp-4);
    }
  }
  /* The hexagrams stacked, or, when the person chose side by side, in a row (the preview is then the full width above the form). */
  .hexes {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .row .hexes {
    flex-flow: row wrap;
    gap: var(--sp-3) var(--sp-5);
  }
  .row .hexes > :global(*) {
    flex: 1 1 16rem;
  }
  @media (min-width: 52rem) {
    .entry.row {
      grid-template-columns: minmax(0, 1fr);
    }
    .entry.row .preview {
      order: -1;
    }
  }
  /* The four values of a line sit two by two, or all in one row when there is room: never three and one. */
  .rows {
    container-type: inline-size;
  }
  .opts.values {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  @container (min-width: 36rem) {
    .opts.values:not(.two) {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  .inputs,
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .opts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .opt {
    position: relative;
    display: inline-flex;
    flex: 1 1 8.5rem;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: var(--sp-1) var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    cursor: pointer;
    font-size: var(--fs-sm);
  }
  .opt:hover {
    border-color: var(--c-ink-muted);
  }
  .opt.checked {
    border-color: var(--c-accent);
    box-shadow: inset 0 0 0 1px var(--c-accent);
    background: var(--c-accent-soft);
    font-weight: var(--fw-semibold);
  }
  .opt:has(input:focus-visible) {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  .opt input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }
  .num {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-md);
    min-width: 1ch;
  }
  .words {
    min-width: 0;
  }
  .preview {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    min-width: 0;
  }
  .status,
  .changing {
    margin: 0;
  }
  .status {
    font-weight: var(--fw-medium);
  }
  .quiet {
    margin: 0;
    color: var(--c-ink-muted);
  }
</style>
