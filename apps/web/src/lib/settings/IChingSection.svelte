<script lang="ts">
  // How this person sees and enters I Ching casts (ADR-0161). Six conventions that differ between traditions; none of them
  // changes what a cast stores, so readings, search and exports are the same under every choice.
  import { DEFAULT_ICHING, HEXAGRAM_PARTS, type HexagramPart } from '@seshatlas/core';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import { t } from '../i18n/index.svelte.js';
  import HexagramFigure from '../methods/HexagramFigure.svelte';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const initial = { ...DEFAULT_ICHING, ...loadedSettings().iching };
  const saver = sectionSave();

  let order = $state(initial.hexagram_order);
  // The sequence is one of the six orders of the three hexagrams; a Select holds it as 'primary,relating,nuclear'.
  let sequence = $state(initial.hexagram_sequence.join(','));
  let flow = $state(initial.hexagram_flow);
  let mark = $state(initial.changing_mark);
  let changingLines = $state(initial.changing_lines);
  let from = $state(initial.entry_from);

  const perms = (rest: readonly HexagramPart[]): HexagramPart[][] =>
    rest.length < 2
      ? [[...rest]]
      : rest.flatMap((p) => perms(rest.filter((q) => q !== p)).map((tail) => [p, ...tail]));
  const part = (p: HexagramPart) =>
    ({
      primary: t('settings.iching.part.primary'),
      relating: t('settings.iching.part.relating'),
      nuclear: t('settings.iching.part.nuclear'),
    })[p];
  const sequences = $derived(
    perms(HEXAGRAM_PARTS).map(([first = 'primary', second = 'relating', third = 'nuclear']) => ({
      value: [first, second, third].join(','),
      label: t('settings.iching.sequence.option', {
        first: part(first),
        second: part(second),
        third: part(third),
      }),
    })),
  );

  const orders = $derived([
    { value: 'king-wen', label: t('settings.iching.order.kingWen') },
    { value: 'fu-xi', label: t('settings.iching.order.fuXi') },
    { value: 'mawangdui', label: t('settings.iching.order.mawangdui') },
  ] as const);
  const flows = $derived([
    { value: 'column', label: t('settings.iching.flow.column') },
    { value: 'row', label: t('settings.iching.flow.row') },
  ] as const);
  const marks = $derived([
    { value: 'traditional', label: t('settings.iching.mark.traditional') },
    { value: 'dot', label: t('settings.iching.mark.dot') },
    { value: 'cross', label: t('settings.iching.mark.cross') },
  ] as const);
  const changing = $derived([
    { value: 'usual', label: t('settings.iching.lines.usual') },
    { value: 'reversed', label: t('settings.iching.lines.reversed') },
    { value: 'none', label: t('settings.iching.lines.none') },
  ] as const);
  const starts = $derived([
    { value: 'bottom', label: t('settings.iching.from.bottom') },
    { value: 'top', label: t('settings.iching.from.top') },
  ] as const);
</script>

<SettingsSection
  id="iching"
  title={t('settings.iching.title')}
  lead={t('settings.iching.lead')}
  onsave={(form) =>
    saver.save(
      {
        iching: {
          hexagram_order: order,
          hexagram_sequence: sequence.split(',') as HexagramPart[],
          hexagram_flow: flow,
          changing_mark: mark,
          changing_lines: changingLines,
          entry_from: from,
        },
      },
      { root: form },
    )}
  busy={saver.busy}
  error={saver.error}
>
  <Select
    label={t('settings.iching.order.label')}
    hint={t('settings.iching.order.hint')}
    error={saver.field('iching/hexagram_order')}
    options={orders}
    bind:value={order}
  />

  <div class="grid">
    <Select
      label={t('settings.iching.sequence.label')}
      hint={t('settings.iching.sequence.hint')}
      error={saver.field('iching/hexagram_sequence')}
      options={sequences}
      bind:value={sequence}
    />
    <div class="choice">
      <Segmented
        label={t('settings.iching.flow.label')}
        options={flows}
        bind:value={flow}
      />
      <p class="meta">{t('settings.iching.flow.hint')}</p>
    </div>
  </div>

  <div class="choice">
    <div class="with-figure">
      <Segmented
        label={t('settings.iching.mark.label')}
        options={marks}
        bind:value={mark}
      />
      <HexagramFigure lines={[9, 6, 7, 8]} size="md" decorative {mark} />
    </div>
    <p class="meta">{t('settings.iching.mark.hint')}</p>
  </div>

  <div class="choice">
    <Segmented
      label={t('settings.iching.lines.label')}
      options={changing}
      bind:value={changingLines}
    />
    <p class="meta">{t('settings.iching.lines.hint')}</p>
  </div>

  <div class="choice">
    <Segmented
      label={t('settings.iching.from.label')}
      options={starts}
      bind:value={from}
    />
    <p class="meta">{t('settings.iching.from.hint')}</p>
  </div>
</SettingsSection>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
    gap: var(--sp-4);
    align-items: start;
  }
  .choice {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .with-figure {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: var(--sp-4);
  }
</style>
