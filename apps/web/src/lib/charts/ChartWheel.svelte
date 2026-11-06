<script lang="ts">
  // The natal chart as an interactive picture (ADR-0069): a core Scene (`buildWesternScene` with the layer model) drawn by
  // SceneFigure (ADR-0068), so it has a caption, a skip link to the tables, ONE tab stop with arrow keys over the bodies in
  // longitude order (Up and Down jump to the aspect lines, the grid, the signs and the houses), pin by Enter, Space or a
  // click, a live line, layer toggles and zoom. Under it a row of chips, one real button per body, is the precise selector on
  // touch. Every mark is named with the text of its table row, and the picture only shows calculations: the tables hold every
  // number. Without houses (no birth place) it is a planets-only wheel, with the reason in the picture and on the page.
  // `minimal` is the scene's `glyphs` density: symbols instead of names; the geometry and the label layout stay the same.
  import { HOUSE_SYSTEMS, type WesternPayload, ZODIAC_SIGNS } from '@seshatlas/core';
  import {
    ASPECT_STYLE,
    type AspectKind,
    asOfDate,
    aspectKind,
    buildWesternScene,
    DEFAULT_WESTERN_LAYERS,
    glyphPath,
    glyphStroke,
    hasGlyph,
    MAJOR_ASPECTS,
    TONE_VAR,
    WESTERN_LAYERS,
    type WesternLayer,
    type WesternStrings,
    walkNodes,
  } from '@seshatlas/core/chartviz';
  import Button from '../components/Button.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { readLayerChoice } from './figure.js';
  import { aspectName, bodyName } from './labels.js';
  import { chartLang, chartT } from './language.js';
  import SceneFigure from './SceneFigure.svelte';
  import { type WesternTexts, westernMarks } from './western-marks.js';

  let {
    payload,
    minimal = false,
    tableId,
  }: {
    payload: WesternPayload;
    minimal?: boolean;
    /** The id of the block holding the tables (the skip link leads there). */
    tableId: string;
  } = $props();
  const uid = $props.id();
  const t = chartT();
  const lang = chartLang();

  type AspectLook = (typeof ASPECT_STYLE)[AspectKind];
  /** A legend sample is drawn from the same style the scene's aspect lines use, so the two cannot drift. */
  const mark = (s: AspectLook) => ({
    fill: 'none',
    stroke: `var(${TONE_VAR[s.tone]})`,
    'stroke-width': s.width,
    'stroke-dasharray': s.dash?.join(' '),
    'stroke-linecap': s.cap === 'round' ? ('round' as const) : undefined,
  });

  // ---- layers: remembered per viewer (SceneFigure writes them), and the scene is rebuilt on every switch ----
  // A layer that is off is left out of the scene rather than hidden: a hidden aspect line would still light its partner
  // body when a body is pinned, with no line to show why. The scene is a few hundred nodes, so building it again is cheap.
  let chosen = $state<Record<string, boolean>>(readLayerChoice('western'));
  const layerOn = (l: WesternLayer) => chosen[l] ?? DEFAULT_WESTERN_LAYERS[l];

  const natalOk = $derived(payload.natal?.status === 'ok' ? payload.natal : null);
  const hasHouses = $derived(natalOk?.houses.status === 'ok');
  // A switch that would change nothing is not offered: no houses, no minor aspects in the chart, no transit data.
  const toggles = $derived(
    WESTERN_LAYERS.filter((l) =>
      l === 'houses' || l === 'angles'
        ? hasHouses
        : l === 'aspects-minor'
          ? (natalOk?.aspects ?? []).some((a) => aspectKind(a.aspect) === 'minor')
          : l === 'transit'
            ? payload.transit.length > 0
            : true,
    ).map((l) => ({
      name: l,
      label: t(`charts.wl.${l}` as MessageKey, { date: asOfDate(payload.as_of) }),
      on: DEFAULT_WESTERN_LAYERS[l],
    })),
  );

  const strings = $derived<WesternStrings>({
    title: t('charts.wheel.title'),
    desc: t('charts.wheel.desc'),
    asc: t('charts.wheel.asc'),
    mc: t('charts.wheel.mc'),
    retrograde: t('charts.wheel.retro'),
    signs: Object.fromEntries(
      ZODIAC_SIGNS.map((s) => [s, t(`charts.wheel.sign.${s}` as MessageKey)]),
    ) as WesternStrings['signs'],
    facts: t('charts.wheel.facts'),
    housesWith: t('charts.wheel.housesWith'),
    housesNone: t('charts.wheel.housesNone'),
    systems: Object.fromEntries(
      HOUSE_SYSTEMS.map((s) => [s, t(`charts.house.${s}` as MessageKey)]),
    ) as NonNullable<WesternStrings['systems']>,
    zodiac: {
      tropical: t('charts.wheel.tropical'),
      sidereal: t('charts.wheel.sidereal'),
    },
    noPlace: t('charts.wheel.noPlace'),
    transitCaption: t('charts.wheel.transitCaption'),
    transitDesc: t('charts.wheel.transitDesc'),
    gridTitle: t('charts.wheel.gridTitle'),
    gridDesc: t('charts.wheel.gridDesc'),
    aspectLine: t('charts.wheel.aspectLine'),
  });

  const scene = $derived.by(() => {
    const natal = natalOk;
    if (!natal) return null;
    const l = lang();
    // The scene takes the finished names in the chart language (a Traditional rendering of a Simplified name included).
    const ids = new Set([
      ...natal.aspects.map((a) => a.aspect),
      ...(payload.transit_to_natal ?? []).map((a) => a.aspect),
    ]);
    const bodies = Object.fromEntries(
      [...natal.bodies, ...payload.transit].map((b) => [
        b.body,
        { [l]: bodyName(payload.labels, b.body, l) },
      ]),
    );
    const aspects = Object.fromEntries(
      [...ids].map((id) => [id, { [l]: aspectName(payload.labels, id, l).toLocaleLowerCase(l) }]),
    );
    return buildWesternScene(
      { ...payload, labels: { ...payload.labels, bodies, aspects } },
      {
        strings,
        density: minimal ? 'glyphs' : 'labelled',
        language: l,
        layers: Object.fromEntries(WESTERN_LAYERS.map((k) => [k, layerOn(k)])),
      },
    );
  });

  // ---- marks: the text of a mark is the text of its table row ----
  const word = (key: string) => t(key as MessageKey);
  const texts = $derived.by((): WesternTexts => {
    const l = lang();
    const labels = payload.labels;
    const body = (id: string) => bodyName(labels, id, l);
    return {
      body: (p) =>
        t(p.house === undefined ? 'charts.wm.body' : 'charts.wm.bodyHouse', {
          name: body(p.body),
          sign: word(`sky.sign.${p.sign}`),
          degree: p.degree.toFixed(2),
          house: p.house ?? 0,
          motion: t(p.retrograde ? 'charts.we.retrograde' : 'charts.we.direct'),
        }),
      aspect: (a) =>
        t('charts.wm.aspect', {
          a: body(a.a),
          aspect: aspectName(labels, a.aspect, l).toLocaleLowerCase(l),
          b: body(a.b),
          orb: a.orb.toFixed(2),
        }),
      house: (c) =>
        t('charts.wm.house', {
          house: c.house,
          sign: word(`sky.sign.${c.sign}`),
          degree: c.degree.toFixed(2),
        }),
      sign: (sign, inside) =>
        inside.length === 0
          ? t('charts.wm.signEmpty', { sign: word(`sky.sign.${sign}`) })
          : t('charts.wm.sign', {
              sign: word(`sky.sign.${sign}`),
              bodies: inside.map((p) => body(p.body)).join(l === 'en' ? ', ' : '、'),
            }),
    };
  });
  const picture = $derived(scene ? westernMarks(scene, payload, texts) : null);

  let pinned = $state<string | null>(null);

  const caption = $derived<MessageKey>(
    !hasHouses
      ? 'charts.wheel.captionNoHouses'
      : minimal
        ? 'charts.wheel.captionMinimal'
        : 'charts.wheel.caption',
  );

  // The legend lists the aspects the scene draws (`western.aspect.<a>.<aspect>.<b>`), majors first in their usual order.
  // shortcut: an aspect id with a dot in it would be skipped; pack ids are plain words, widen the key if one needs it.
  const legend = $derived.by(() => {
    if (!scene) return [];
    const used = [
      ...new Set(
        [...walkNodes(scene.layers)]
          .filter((n) => n.role === 'aspect')
          .map((n) => n.key.split('.'))
          .filter((k) => k.length === 5)
          .map((k) => k[3] as string),
      ),
    ];
    const rank = (id: string) => {
      const k = (MAJOR_ASPECTS as readonly string[]).indexOf(id);
      return k < 0 ? MAJOR_ASPECTS.length : k;
    };
    return used
      .map((id, i) => ({ id, i }))
      .sort((x, y) => rank(x.id) - rank(y.id) || x.i - y.i)
      .map(({ id }) => ({
        id,
        style: ASPECT_STYLE[aspectKind(id)],
        name: aspectName(payload.labels, id, lang()),
      }));
  });
</script>

{#snippet sample(style: AspectLook)}
  <svg class="sample" viewBox="0 0 36 12" aria-hidden="true" focusable="false">
    {#if style.shape === 'ring'}
      <circle class="asp" cx="18" cy="6" r="3.5" {...mark(style)} />
    {:else}
      <line class="asp" x1="2" y1="6" x2="34" y2="6" {...mark(style)} />
    {/if}
  </svg>
{/snippet}

{#snippet below(pin: (key: string) => void)}
  {#if picture && picture.bodies.length}
    <!-- Chips: a real button per body, the precise selector on touch; pressing one pins it like the keyboard does. -->
    <div class="chips" role="group" aria-labelledby="{uid}-chips">
      <p class="chips-title" id="{uid}-chips">{t('charts.wm.chips')}</p>
      <ul>
        {#each picture.bodies as c (c.key)}
          <li>
            <Button
              size="sm"
              variant={pinned === c.key ? 'primary' : 'secondary'}
              aria-pressed={pinned === c.key}
              onclick={() => pin(c.key)}
            >
              <span class="chip">
                {#if hasGlyph(`body.${c.body}`)}
                  <svg class="chip-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path
                      d={glyphPath(`body.${c.body}`, 12, 12, 24)}
                      fill="none"
                      stroke="currentColor"
                      stroke-width={glyphStroke(24)}
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                {/if}
                {bodyName(payload.labels, c.body, lang())}
              </span>
            </Button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
  {#if legend.length}
    <p class="legend-title" id="{uid}-legend">{t('charts.wheel.legend')}</p>
    <ul class="legend" aria-labelledby="{uid}-legend">
      {#each legend as l (l.id)}
        <li>{@render sample(l.style)}<span>{l.name}</span></li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#if scene && picture}
  <div class="wheel">
    <SceneFigure
      {scene}
      caption={t(caption)}
      {tableId}
      marks={picture.marks}
      navigate={picture.navigate}
      also={picture.also}
      layers={toggles}
      storageKey="western"
      bind:chosen
      bind:pinned
      minWidth={340}
      maxWidth={544}
      help={t('charts.wm.keys')}
      {below}
    />
  </div>
{/if}

<style>
  .wheel {
    min-width: 0;
  }
  .chips {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .chips-title,
  .legend-title {
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .chips ul,
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .legend {
    gap: var(--sp-2) var(--sp-5);
    font-size: var(--fs-sm);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .sample {
    flex: none;
    width: 2.25rem;
    height: auto;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
  }
  .chip-glyph {
    width: 1.15em;
    height: 1.15em;
    flex: none;
  }
  @media (pointer: coarse) {
    .chips :global(.btn) {
      min-height: var(--tap);
    }
  }
  @media print {
    .chips,
    .chips-title {
      display: none;
    }
  }
</style>
