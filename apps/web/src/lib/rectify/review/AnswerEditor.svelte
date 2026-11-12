<script lang="ts">
  // The editor of one answer on the Review screen (MRE.3 U6): the fields of the answer's value kind, a stated precision where the kind has
  // one, and the confidence. Saving checks the value with the same schema the server uses; nothing is sent from here, the parent hands the
  // input to the case store. The value kind is the one the question takes (a date question takes three, offered as "Enter as").

  import {
    AnswerInput,
    type AnswerValueKind,
    CONFIDENCES,
    EVENT_CATEGORIES,
    type Question,
    SUN_STATE_OPTIONS,
  } from '@seshatlas/core';
  import { onMount, untrack } from 'svelte';
  import Button from '../../components/Button.svelte';
  import Select from '../../components/Select.svelte';
  import Switch from '../../components/Switch.svelte';
  import TextArea from '../../components/TextArea.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import {
    branchChar,
    CYCLE,
    editKindOf,
    type Fields,
    fieldsOf,
    kindsOf,
    precisionsOf,
    valueFrom,
  } from './review.js';

  interface Props {
    question: Question | undefined;
    /** The answer as it stands (its value fills the fields), or undefined for a question not answered yet. */
    initial: AnswerInput | undefined;
    /** Today as YYYY-MM-DD: the day a new "age now" answer is dated. The caller reads the clock. */
    today: string;
    onsave: (input: AnswerInput) => void;
    oncancel: () => void;
  }
  let { question, initial, today, onsave, oncancel }: Props = $props();

  const uid = $props.id();
  let form = $state<HTMLFormElement>();
  let kind = $state<AnswerValueKind>(untrack(() => editKindOf(question, initial)) ?? 'text');
  const f = $state<Fields>(untrack(() => fieldsOf(initial?.value, question, today)));
  let precision = $state<string>(untrack(() => initial?.precision ?? ''));
  let confidence = $state<string>(untrack(() => initial?.confidence ?? ''));
  let problem = $state<'invalid' | 'order' | null>(null);

  const kinds = $derived(kindsOf(question));
  const precisions = $derived(precisionsOf(kind));
  const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
  const numbered = (from: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({ value: String(from + i), label: String(from + i) }));

  const kindOptions = $derived(
    (kinds.includes(kind) ? kinds : [kind]).map((k) => ({
      value: k,
      label: t('rectify.review.edit.kindName', { kind: k }),
    })),
  );
  const optionList = $derived(
    (question?.options ?? SUN_STATE_OPTIONS).map((o) => ({
      value: o,
      label: t('rectify.review.opt', { o }),
    })),
  );
  const signOptions = $derived(
    upTo(12).map((i) => ({ value: String(i), label: t('rectify.review.sign', { n: String(i) }) })),
  );
  const precisionOptions = $derived([
    { value: '', label: t('rectify.review.edit.notStated') },
    ...precisions.map((p) => ({ value: p, label: t('rectify.review.prec', { p }) })),
  ]);
  const confidenceOptions = $derived([
    { value: '', label: t('rectify.review.edit.notStated') },
    ...CONFIDENCES.map((c) => ({ value: c, label: t('rectify.review.conf', { c }) })),
  ]);

  function tick(i: number, on: boolean) {
    f.branches = on ? [...f.branches, i] : f.branches.filter((b) => b !== i);
  }

  function save() {
    const built = valueFrom(kind, f);
    if ('problem' in built) {
      problem = built.problem;
      return;
    }
    // A kind with no precision of its own keeps the one the answer had.
    const stated = precisions.length > 0 ? precision : (initial?.precision ?? '');
    const parsed = AnswerInput.safeParse({
      state: 'answered',
      value: built.value,
      ...(stated ? { precision: stated } : {}),
      ...(confidence ? { confidence } : {}),
    });
    if (!parsed.success) {
      problem = 'invalid';
      return;
    }
    onsave(parsed.data);
  }

  onMount(() => form?.querySelector<HTMLElement>('input, select, textarea')?.focus());
</script>

<form
  bind:this={form}
  class="editor"
  aria-labelledby="ed-{uid}"
  onsubmit={(e) => {
    e.preventDefault();
    save();
  }}
>
  <h4 id="ed-{uid}">{t('rectify.review.edit.title')}</h4>

  {#if kindOptions.length > 1}
    <Select
      label={t('rectify.review.edit.kind')}
      options={kindOptions}
      bind:value={kind}
      onchange={() => (problem = null)}
    />
  {/if}

  <div class="fields">
    {#if kind === 'choice'}
      <Select label={t('rectify.review.edit.option')} options={optionList} bind:value={f.option} />
    {:else if kind === 'ganzhi'}
      <Select
        label={t('rectify.review.edit.ganzhi')}
        options={CYCLE.map((label, i) => ({ value: String(i), label }))}
        bind:value={f.gz}
      />
    {:else if kind === 'branches'}
      <fieldset class="checks">
        <legend>{t('rectify.review.edit.branches')}</legend>
        {#each upTo(12) as i (i)}
          <label class="check">
            <input
              type="checkbox"
              checked={f.branches.includes(i)}
              onchange={(e) => tick(i, e.currentTarget.checked)}
            />
            <span lang="zh">{branchChar(i)}</span>
          </label>
        {/each}
      </fieldset>
    {:else if kind === 'branch'}
      <Select
        label={t('rectify.review.edit.branch')}
        options={upTo(12).map((i) => ({
          value: String(i),
          label: t('rectify.review.v.branch', {
            animal: t('rectify.review.animal', { n: String(i) }),
            char: branchChar(i),
          }),
        }))}
        bind:value={f.branch}
      />
    {:else if kind === 'sign'}
      <Select
        label={t('rectify.review.edit.sign')}
        options={signOptions}
        bind:value={f.sign}
      />
    {:else if kind === 'weekday'}
      <Select
        label={t('rectify.review.edit.weekday')}
        options={upTo(7).map((i) => ({
          value: String(i),
          label: t('rectify.review.weekday', { n: String(i) }),
        }))}
        bind:value={f.weekday}
      />
    {:else if kind === 'lunar_date'}
      <TextInput
        inputmode="numeric"
        label={t('rectify.review.edit.lunarYear')}
        bind:value={f.ly}
      />
      <Select label={t('rectify.review.edit.lunarMonth')} options={numbered(1, 12)} bind:value={f.lm} />
      <Select label={t('rectify.review.edit.lunarDay')} options={numbered(1, 30)} bind:value={f.ld} />
      <Switch label={t('rectify.review.edit.lunarLeap')} bind:checked={f.leap} />
    {:else if kind === 'yun_age'}
      <TextInput inputmode="numeric" label={t('rectify.review.edit.yunYears')} bind:value={f.yy} />
      <TextInput inputmode="numeric" label={t('rectify.review.edit.yunMonths')} bind:value={f.ym} />
      <TextInput inputmode="numeric" label={t('rectify.review.edit.yunDays')} bind:value={f.yd} />
    {:else if kind === 'clock'}
      <TextInput type="time" label={t('rectify.review.edit.from')} bind:value={f.cfrom} />
      <TextInput type="time" label={t('rectify.review.edit.toOptional')} bind:value={f.cto} />
    {:else if kind === 'date_range'}
      <TextInput type="date" label={t('rectify.review.edit.from')} bind:value={f.dfrom} />
      <TextInput type="date" label={t('rectify.review.edit.to')} bind:value={f.dto} />
    {:else if kind === 'year_range'}
      <TextInput inputmode="numeric" label={t('rectify.review.edit.fromYear')} bind:value={f.yfrom} />
      <TextInput inputmode="numeric" label={t('rectify.review.edit.toYear')} bind:value={f.yto} />
    {:else if kind === 'age_now'}
      <TextInput inputmode="numeric" label={t('rectify.review.edit.age')} bind:value={f.age} />
      <TextInput type="date" label={t('rectify.review.edit.asOf')} bind:value={f.asof} />
    {:else if kind === 'event'}
      <Select
        label={t('rectify.review.edit.eventKind')}
        options={EVENT_CATEGORIES.map((c) => ({ value: c, label: t('rectify.review.event', { c }) }))}
        bind:value={f.ecat}
      />
      <TextInput
        label={t('rectify.review.edit.eventDate')}
        hint={t('rectify.review.edit.eventDateHint')}
        bind:value={f.edate}
      />
      <TextInput label={t('rectify.review.edit.eventNote')} maxlength={200} bind:value={f.enote} />
    {:else if kind === 'text'}
      <TextArea label={t('rectify.review.edit.text')} bind:value={f.text} />
    {/if}

    {#if precisions.length > 0}
      <Select label={t('rectify.review.edit.precision')} options={precisionOptions} bind:value={precision} />
    {/if}
    <Select label={t('rectify.review.edit.confidence')} options={confidenceOptions} bind:value={confidence} />
  </div>

  {#if problem}
    <p class="problem" role="alert">
      {problem === 'order' ? t('rectify.review.edit.order') : t('rectify.review.edit.invalid')}
    </p>
  {/if}
  <div class="buttons">
    <Button type="submit" variant="primary">{t('rectify.review.edit.save')}</Button>
    <Button onclick={oncancel}>{t('rectify.review.edit.cancel')}</Button>
  </div>
</form>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper);
  }
  h4 {
    margin: 0;
    font-size: var(--fs-md, 1rem);
  }
  .fields {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
    align-items: start;
  }
  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-3);
    grid-column: 1 / -1;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .checks legend {
    margin-block-end: var(--sp-1);
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-block-size: var(--tap);
    min-inline-size: var(--tap);
  }
  .problem {
    margin: 0;
    padding-inline-start: var(--sp-3);
    border-inline-start: 3px solid var(--c-danger, var(--c-warning));
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
