<script lang="ts">
  // Type a cast instead of choosing each line (SPEC §7.7). One field, open by default: the person types the result of their
  // cast in one of three shapes (six line values, two trigrams and a moving line, or a hexagram and its changing lines) and
  // core's `castFromTyped` tells the shape from its structure. The shape it found, what it read and any problem are shown as
  // they type; only Enter or the button (to the right of the box) sets the six lines, which the person still sees, checks and
  // can change one by one. The explanation of the three shapes is in the toggletip beside the label (ADR-0160, amendment
  // 2026-12-21). Nothing is suggested or filled in (P1).
  import { type CastLine, castFromTyped, type TypedRead } from '@seshatlas/core';
  import Button from '../components/Button.svelte';
  import Field from '../components/Field.svelte';
  import Hint from '../help/Hint.svelte';
  import { t, zhLang } from '../i18n/index.svelte.js';
  import { ichingPrefs } from './iching-prefs.js';

  interface Props {
    disabled?: boolean;
    /** The six values read from what was typed, bottom line first. */
    onapply: (lines: CastLine[]) => void;
  }

  let { disabled = false, onapply }: Props = $props();

  let text = $state('');
  let input = $state<HTMLInputElement | undefined>();
  /** A problem shows once the person has tried to set the lines or left the field with something in it, not while they type. */
  let tried = $state(false);
  /** What a failed Enter says aloud: the field already has the focus, so nothing else would be read. */
  let failure = $state('');

  // How this person numbers hexagrams, reads 6 to 9 and orders six values (Settings, ADR-0161).
  const prefs = $derived(ichingPrefs());
  const read = $derived(
    castFromTyped(text, {
      order: prefs.hexagram_order,
      changing: prefs.changing_lines,
      from: prefs.entry_from,
    }),
  );
  const empty = $derived(read === null);
  $effect(() => {
    if (empty) tried = false;
  });

  const KIND = {
    values: 'iching.typed.values.label',
    trigrams: 'iching.typed.trigrams.label',
    hexagram: 'iching.typed.hexagram.label',
  } as const;
  const ERROR = {
    values: 'iching.typed.error.values',
    upper: 'iching.typed.error.upper',
    lower: 'iching.typed.error.lower',
    moving: 'iching.typed.error.moving',
    hexagram: 'iching.typed.error.hexagram',
    changing: 'iching.typed.error.changing',
    none: 'iching.typed.error.none',
    shape: 'iching.typed.error.shape',
  } as const;
  const problem = $derived(
    !read ? t(ERROR.shape) : read.ok ? undefined : t(ERROR[read.field], { from: prefs.entry_from }),
  );
  /** The words of the shapes that depend on the person's settings. */
  const wording = $derived({
    from: prefs.entry_from,
    mode: prefs.changing_lines,
    order: t('iching.order', { order: prefs.hexagram_order }),
  });

  /** Trigram numbers, 先天数: the order of the table is the number. */
  const TRIGRAMS = [
    ['☰', '乾'],
    ['☱', '兑'],
    ['☲', '离'],
    ['☳', '震'],
    ['☴', '巽'],
    ['☵', '坎'],
    ['☶', '艮'],
    ['☷', '坤'],
  ] as const;
  const tri = (n = 0) => {
    const [symbol = '', name = ''] = TRIGRAMS[n - 1] ?? [];
    return `${n} ${symbol} ${name}`;
  };

  /** What was read, in words the person can check against what they typed. */
  function detail(r: Extract<TypedRead, { ok: true }>): string {
    const [first = 0, second = 0, third = 0] = r.parts;
    if (r.kind === 'values') return r.parts.join(' ');
    if (r.kind === 'trigrams')
      return t('iching.typed.got.trigrams', {
        upper: tri(first),
        lower: tri(second),
        moving: third,
      });
    return t('iching.typed.got.hexagram', {
      n: prefs.hexagram_order === 'king-wen' ? first : `${first} (${wording.order})`,
      count: r.parts.length - 1,
      lines: r.parts.slice(1).join(', '),
    });
  }

  function run(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (read?.ok) {
      failure = '';
      onapply(read.lines);
    } else {
      failure = problem ?? '';
      input?.focus();
    }
  }
</script>

<div class="typed">
  <form onsubmit={run}>
    <Field label={t('iching.typed.field')} hint={t('iching.typed.hint')} error={tried ? problem : undefined}>
      {#snippet aside()}
        <Hint name={t('iching.typed.help')}>
          <div class="explain">
            <p class="intro">{t('iching.typed.intro')}</p>
            <ul class="shapes">
              <li><strong>{t('iching.typed.values.label', wording)}</strong> <code>789867</code> {t('iching.typed.values.shape', wording)}</li>
              <li><strong>{t('iching.typed.trigrams.label')}</strong> <code>3 5 2</code> {t('iching.typed.trigrams.shape')}</li>
              <li><strong>{t('iching.typed.hexagram.label')}</strong> <code>11 25</code> {t('iching.typed.hexagram.shape', wording)}</li>
            </ul>
            <ul class="legend" aria-label={t('iching.typed.trigrams.numbers')}>
              {#each TRIGRAMS as [symbol, name], i (name)}
                <li><span class="n">{i + 1}</span> <span aria-hidden="true">{symbol}</span> <span lang={zhLang()}>{name}</span></li>
              {/each}
            </ul>
          </div>
        </Hint>
      {/snippet}
      {#snippet children({ id, describedby, invalid })}
        <div class="entry">
          <input
            bind:this={input}
            class="control"
            {id}
            aria-describedby={describedby}
            aria-invalid={invalid || undefined}
            bind:value={text}
            oninput={() => (failure = '')}
            onblur={() => {
              if (!empty) tried = true;
            }}
            {disabled}
            autocomplete="off"
            spellcheck="false"
          />
          <Button type="submit" {disabled}>{t('iching.typed.set')}</Button>
        </div>
      {/snippet}
    </Field>
    {#if read?.kind}
      <p class="read">
        {t('iching.typed.read', { kind: t(KIND[read.kind], wording) })}{#if read.ok}: {detail(read)}{/if}
      </p>
    {/if}
    <p class="visually-hidden" aria-live="polite">{failure}</p>
  </form>
</div>

<style>
  .typed {
    min-width: 0;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  /* The (i) sits right after the label, not at the far end of the row. */
  form :global(.row) {
    justify-content: flex-start;
  }
  /* The input takes what the button leaves; the button keeps its size, so nothing overflows down to 320 px. */
  .entry {
    display: flex;
    gap: var(--sp-2);
  }
  .entry > .control {
    flex: 1 1 0;
    width: auto;
    min-width: 0;
  }
  .entry > :global(.btn) {
    flex: none;
  }
  .explain {
    display: grid;
    gap: var(--sp-3);
    margin-top: var(--sp-2);
  }
  .explain p,
  .explain ul {
    margin: 0;
  }
  .shapes {
    display: grid;
    gap: var(--sp-2);
    padding: 0;
    list-style: none;
  }
  .shapes strong {
    display: block;
  }
  code {
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
  }
  .read {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-4);
    padding: 0;
    list-style: none;
  }
  .n {
    font-weight: var(--fw-semibold);
  }
</style>
