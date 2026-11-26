<script lang="ts">
  // Human Design (SPEC §12.12): ids and numbers only, in the order of the payload: the design moment, the 13 bodies at birth and at
  // the design moment (each as one cell `gate.line.colour.tone.base`, one activation to a table cell), then what follows from them
  // (the defined centres and channels, the type, the authority, the profile, the areas, the angle and its four gates). Nothing here
  // names a gate, a channel, a centre, a type or an authority, and nothing says what an id or a number means (P2): the tab is
  // a record of the calculation. No glossary, no (i) button, no picture and no print view; copy as text stays.
  import type { HumanDesignPayload } from '@seshatlas/core';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { chartT } from './language.js';

  let {
    payload,
    schoolLabel,
  }: {
    payload: HumanDesignPayload;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
  } = $props();
  const t = chartT();
  const uid = $props.id();

  // A body the catalog has no name for (an id this version does not know) shows as its id.
  const bodyName = (id: string) => {
    const key = `charts.body.${id}` as MessageKey;
    const name = t(key);
    return name === key ? id : name;
  };
  const cells = (rows: HumanDesignPayload['birth']) =>
    rows.map((c) => ({
      body: c.body,
      name: bodyName(c.body),
      cell: `${c.gate}.${c.line}.${c.colour}.${c.tone}.${c.base}`,
    }));
  // A list of ids, separated by commas (never by a space alone: a redactor reads two numbers with a space between as a phone number).
  const list = (xs: readonly (string | number)[]) =>
    xs.length === 0 ? t('charts.hd.none') : xs.join(', ');
  const areas = $derived(/^definition-(\d+)$/.exec(payload.definition_id)?.[1]);

  type Row = readonly [label: string, value: string];
  const tables = $derived([
    { key: 'birth', title: t('charts.hd.birth'), rows: cells(payload.birth) },
    { key: 'design', title: t('charts.hd.design'), rows: cells(payload.design) },
  ]);
  const summary = $derived<Row[]>([
    [t('charts.hd.centres'), list(payload.centres)],
    [t('charts.hd.channels'), list(payload.channels)],
    [t('charts.hd.type'), payload.type_id],
    [t('charts.hd.authority'), payload.authority_id],
    [t('charts.hd.profile'), payload.profile],
    [
      t('charts.hd.areas'),
      areas === undefined ? payload.definition_id : `${areas} (${payload.definition_id})`,
    ],
  ]);
  const angle = $derived<Row[]>([
    [t('charts.hd.angle'), payload.cross.angle_id ?? t('charts.hd.none')],
    [t('charts.hd.gates'), list(payload.cross.gates)],
  ]);
  const pack = $derived(payload.pack);
  const node = $derived(
    payload.options.node === 'true' || payload.options.node === 'mean'
      ? t(`charts.set.node.${payload.options.node}`)
      : payload.options.node,
  );
</script>

{#snippet labelled(title: string, key: string, body: readonly Row[])}
  <section aria-labelledby="hd-{uid}-{key}" data-section={key}>
    <h4 id="hd-{uid}-{key}">{title}</h4>
    <table class="calc">
      <caption class="visually-hidden">{title}</caption>
      <tbody>
        {#each body as [label, value] (label)}
          <tr><th scope="row">{label}</th><td>{value}</td></tr>
        {/each}
      </tbody>
    </table>
  </section>
{/snippet}

<div class="hd">
  <section aria-labelledby="hd-{uid}-moment" data-section="moment">
    <h4 id="hd-{uid}-moment">{t('charts.hd.moment')}</h4>
    <table class="calc">
      <caption class="visually-hidden">{t('charts.hd.moment')}</caption>
      <tbody>
        <tr><th scope="row">{t('charts.hd.instant')}</th><td>{payload.design_instant}</td></tr>
      </tbody>
    </table>
    <p class="note">{t('charts.hd.momentNote')}</p>
  </section>

  {#each tables as tb (tb.key)}
    <section aria-labelledby="hd-{uid}-{tb.key}" data-section={tb.key}>
      <h4 id="hd-{uid}-{tb.key}">{tb.title}</h4>
      <table class="calc">
        <caption class="visually-hidden">{tb.title}</caption>
        <thead>
          <tr>
            <th scope="col">{t('charts.we.body')}</th>
            <th scope="col">{t('charts.hd.cell')}</th>
          </tr>
        </thead>
        <tbody>
          {#each tb.rows as r (r.body)}
            <tr><th scope="row">{r.name}</th><td class="cell">{r.cell}</td></tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/each}

  {@render labelled(t('charts.hd.summary'), 'summary', summary)}
  {@render labelled(t('charts.hd.angleGates'), 'angle', angle)}

  <p class="note">
    {t('charts.zw.pack')}: {pack.pack ?? t('charts.we.packBuiltIn')};
    {t('charts.zw.school')}: {schoolLabel?.(pack.pack, pack.school) ?? pack.school};
    {t('charts.hd.node')}: {node};
    {t('charts.hd.ephemeris')}: {payload.library.name} {payload.library.version}
  </p>
</div>

<style>
  .hd {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  /* Two columns that wrap, so a phone shows every value without a sideways scroll. */
  table.calc th,
  table.calc td {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  table.calc th {
    min-width: 7rem;
  }
  .cell {
    font-variant-numeric: tabular-nums;
  }
  .note {
    margin: var(--sp-1) 0 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
