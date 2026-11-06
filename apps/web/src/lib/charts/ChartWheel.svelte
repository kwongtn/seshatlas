<script lang="ts">
  // A drawing of the natal chart from the same numbers as the tables: the signs, the twelve houses, the
  // planets and points at their longitudes, and the aspect lines. It only shows calculations; the SVG is
  // hidden from assistive technology because the tables below the chart hold every number. Without houses (no
  // birth place) it is a planets-only wheel: 0 degrees Aries at 9 o'clock, no house spokes, numbers or angle marks.
  // `minimal` swaps the names on the labels for the glyphs alone; the geometry and the label layout stay the same.
  import { type WesternPayload, ZODIAC_SIGNS } from '@seshatlas/core';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import { aspectName, pickName } from './labels.js';
  import { chartLang, chartT } from './language.js';
  import {
    aspectKind,
    BODY_GLYPHS,
    CX,
    CY,
    layoutBodies,
    MAJOR_ASPECTS,
    norm360,
    polar,
    R,
    radialLabel,
    SIGN_GLYPHS,
    SIZE,
    sectorPath,
    shortName,
    wheelAngle,
  } from './wheel.js';

  let { payload, minimal = false }: { payload: WesternPayload; minimal?: boolean } = $props();
  const uid = $props.id();
  const t = chartT();
  const lang = chartLang();

  /** Markers closer than this (degrees) are nudged apart: about one text line at the inner end of a label. */
  const MIN_GAP = 7.5;

  function nameOf(table: WesternPayload['labels']['bodies'], id: string): string {
    return pickName(table[id], lang()) ?? id;
  }

  const wheel = $derived.by(() => {
    const natal = payload.natal;
    if (natal?.status !== 'ok') return null;
    const cusps = natal.houses.status === 'ok' ? natal.houses.cusps : [];
    const first = cusps[0];
    // Houses known: the first cusp is the anchor. Otherwise 0 degrees Aries is.
    const hasHouses = first !== undefined;
    const ang = (lon: number) => wheelAngle(lon, first?.longitude ?? 0);

    const signs = SIGN_GLYPHS.map((glyph, i) => {
      const a0 = ang(i * 30);
      const mid = polar(a0 + 15, (R.signOut + R.signIn) / 2);
      return {
        key: i,
        d: sectorPath(a0, a0 + 30, R.signOut, R.signIn),
        glyph,
        abbr: t(`charts.wheel.sign.${ZODIAC_SIGNS[i]}` as MessageKey),
        x: mid.x,
        y: mid.y,
        alt: i % 2 === 1,
      };
    });

    const houses = cusps.map((c, i) => {
      const next = (cusps[(i + 1) % cusps.length] ?? c).longitude;
      const mid = ang(c.longitude + norm360(next - c.longitude) / 2);
      return {
        key: c.house,
        no: c.house,
        from: polar(ang(c.longitude), R.inner),
        to: polar(ang(c.longitude), R.signIn),
        num: polar(mid, (R.inner + R.houseNo) / 2),
      };
    });

    const angles = hasHouses ? natal.angles : [];
    const angleSpokes = angles
      .filter((p) => ['asc', 'mc', 'dsc', 'ic'].includes(p.body))
      .map((p) => ({
        key: p.body,
        from: polar(ang(p.longitude), R.inner),
        to: polar(ang(p.longitude), R.signOut),
      }));

    const placed = [...natal.bodies, ...angles.filter((p) => p.body === 'asc' || p.body === 'mc')];
    const display = layoutBodies(
      placed.map((p) => p.longitude),
      MIN_GAP,
    );
    // A glyph and a short name; minimal keeps the glyph alone (a body without one keeps its short name).
    const label = (id: string) => {
      const glyph = BODY_GLYPHS[id] ?? '';
      const name = shortName(nameOf(payload.labels.bodies, id));
      return minimal && glyph ? glyph : `${glyph} ${name}`.trim();
    };
    const markers = placed.map((p, i) => {
      const point = p.body === 'asc' || p.body === 'mc';
      const shown = ang(display[i] ?? p.longitude);
      const text = point ? t(`charts.wheel.${p.body}` as MessageKey) : label(p.body);
      const at = polar(shown, R.label);
      return {
        key: p.body,
        point,
        text: p.retrograde ? `${text} ${t('charts.wheel.retro')}` : text,
        tickFrom: polar(ang(p.longitude), R.signIn),
        tickTo: polar(ang(p.longitude), R.tick),
        link: polar(shown, R.label),
        bent: Math.abs(shown - ang(p.longitude)) > 0.5,
        x: at.x,
        y: at.y,
        ...radialLabel(shown),
      };
    });

    const where = new Map(placed.map((p) => [p.body, ang(p.longitude)]));
    const aspects = natal.aspects.flatMap((s) => {
      const a = where.get(s.a);
      const b = where.get(s.b);
      if (a === undefined || b === undefined) return [];
      const kind = aspectKind(s.aspect);
      const between = ((b - a + 540) % 360) - 180;
      return [
        {
          key: `${s.a}|${s.b}|${s.aspect}`,
          id: s.aspect,
          kind,
          from: polar(a, R.inner),
          to: polar(b, R.inner),
          ring: polar(a + between / 2, R.inner - 6),
        },
      ];
    });
    const used = [...new Set(aspects.map((s) => s.id))];
    const rank = (id: string) => {
      const k = (MAJOR_ASPECTS as readonly string[]).indexOf(id);
      return k < 0 ? MAJOR_ASPECTS.length : k;
    };
    // Major aspects first, in their usual order; others as they came.
    const legend = used
      .map((id, i) => ({ id, i }))
      .sort((x, y) => rank(x.id) - rank(y.id) || x.i - y.i)
      .map(({ id }) => ({
        id,
        kind: aspectKind(id),
        name: aspectName(payload.labels, id, lang()),
      }));

    return { hasHouses, signs, houses, angleSpokes, markers, aspects, legend };
  });
  const caption = $derived<MessageKey>(
    !wheel?.hasHouses
      ? 'charts.wheel.captionNoHouses'
      : minimal
        ? 'charts.wheel.captionMinimal'
        : 'charts.wheel.caption',
  );
</script>

{#snippet sample(kind: string)}
  <svg class="sample" viewBox="0 0 36 12" aria-hidden="true" focusable="false">
    {#if kind === 'conjunction'}
      <circle class="asp asp-conjunction" cx="18" cy="6" r="3.5" />
    {:else}
      <line class="asp asp-{kind}" x1="2" y1="6" x2="34" y2="6" />
    {/if}
  </svg>
{/snippet}

{#if wheel}
  <figure class="wheel" class:minimal>
    <svg viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true" focusable="false">
      <circle class="face" cx={CX} cy={CY} r={R.signOut} />
      {#each wheel.signs as s (s.key)}
        <path class="sign" class:alt={s.alt} d={s.d} />
        {#if minimal}
          <text class="glyph" x={s.x} y={s.y + 6} text-anchor="middle">{s.glyph}</text>
        {:else}
          <text class="glyph" x={s.x} y={s.y - 2} text-anchor="middle">{s.glyph}</text>
          <text class="abbr" x={s.x} y={s.y + 11} text-anchor="middle">{s.abbr}</text>
        {/if}
      {/each}
      <circle class="ring" cx={CX} cy={CY} r={R.inner} />
      {#if wheel.hasHouses}<circle class="ring" cx={CX} cy={CY} r={R.houseNo} />{/if}
      {#each wheel.houses as h (h.key)}
        <line class="spoke" x1={h.from.x} y1={h.from.y} x2={h.to.x} y2={h.to.y} />
        <text class="no" x={h.num.x} y={h.num.y + 4} text-anchor="middle">{h.no}</text>
      {/each}
      {#each wheel.angleSpokes as s (s.key)}
        <line class="spoke angle" x1={s.from.x} y1={s.from.y} x2={s.to.x} y2={s.to.y} />
      {/each}
      {#each wheel.aspects as s (s.key)}
        {#if s.kind === 'conjunction'}
          <circle class="asp asp-conjunction" cx={s.ring.x} cy={s.ring.y} r="3.5" />
        {:else}
          <line class="asp asp-{s.kind}" x1={s.from.x} y1={s.from.y} x2={s.to.x} y2={s.to.y} />
        {/if}
      {/each}
      {#each wheel.markers as m (m.key)}
        <line class="tick" x1={m.tickFrom.x} y1={m.tickFrom.y} x2={m.tickTo.x} y2={m.tickTo.y} />
        {#if m.bent}
          <line class="tick" x1={m.tickTo.x} y1={m.tickTo.y} x2={m.link.x} y2={m.link.y} />
        {/if}
        <text
          class="lbl"
          class:point={m.point}
          x={m.x}
          y={m.y}
          dy="0.35em"
          text-anchor={m.anchor}
          transform="rotate({m.rotate} {m.x} {m.y})">{m.text}</text
        >
      {/each}
    </svg>
    {#if wheel.legend.length}
      <p class="legend-title" id="{uid}-legend">{t('charts.wheel.legend')}</p>
      <ul class="legend" aria-labelledby="{uid}-legend">
        {#each wheel.legend as l (l.id)}
          <li>{@render sample(l.kind)}<span>{l.name}</span></li>
        {/each}
      </ul>
    {/if}
    <figcaption>{t(caption)}</figcaption>
  </figure>
{/if}

<style>
  .wheel {
    /* Aspect colours reuse the app tokens, so the dark theme follows. Colour is never the only cue: each type
       also has its own dash pattern (see the .asp-* rules). */
    --w-conj: var(--c-ink);
    --w-sextile: var(--c-accent);
    --w-square: var(--c-danger);
    --w-trine: var(--c-success);
    --w-opposition: var(--c-warning);
    --w-minor: var(--c-ink-faint);
    margin: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .wheel > svg {
    display: block;
    width: 100%;
    max-width: 34rem;
    height: auto;
    margin-inline: auto;
    font-family: var(--font-sans);
  }
  .face {
    fill: var(--c-paper-raised);
    stroke: var(--c-line-strong);
    stroke-width: 1;
  }
  .sign {
    fill: var(--c-paper-raised);
    stroke: var(--c-line-strong);
    stroke-width: 0.75;
  }
  .sign.alt {
    fill: var(--c-paper-sunken);
  }
  .ring {
    fill: none;
    stroke: var(--c-line-strong);
    stroke-width: 0.75;
  }
  .spoke {
    stroke: var(--c-ink-faint);
    stroke-width: 0.75;
  }
  .spoke.angle {
    stroke: var(--c-ink);
    stroke-width: 2;
  }
  .tick {
    stroke: var(--c-ink);
    stroke-width: 1;
  }
  text {
    fill: var(--c-ink);
    paint-order: stroke;
    stroke: var(--c-paper-raised);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  /* On the plain sign ring there is no line to keep clear of. */
  .glyph,
  .abbr {
    stroke: none;
  }
  .glyph {
    font-size: 14px;
  }
  .abbr,
  .no {
    font-size: 11px;
  }
  .no {
    fill: var(--c-ink-muted);
  }
  .lbl {
    font-size: 12px;
  }
  .lbl.point {
    font-weight: var(--fw-semibold);
  }
  /* Symbols only: larger, since they carry the whole label (the layout gap still holds one line of this size). */
  .minimal .glyph {
    font-size: 18px;
  }
  .minimal .lbl {
    font-size: 16px;
  }
  .asp {
    fill: none;
    stroke-linecap: round;
  }
  .asp-conjunction {
    stroke: var(--w-conj);
    stroke-width: 1.5;
  }
  .asp-sextile {
    stroke: var(--w-sextile);
    stroke-width: 1.25;
    stroke-dasharray: 6 4;
  }
  .asp-square {
    stroke: var(--w-square);
    stroke-width: 2.25;
  }
  .asp-trine {
    stroke: var(--w-trine);
    stroke-width: 1.25;
  }
  .asp-opposition {
    stroke: var(--w-opposition);
    stroke-width: 1.5;
    stroke-dasharray: 10 3;
    stroke-linecap: butt;
  }
  .asp-minor {
    stroke: var(--w-minor);
    stroke-width: 1.5;
    stroke-dasharray: 1 4;
  }
  .legend-title {
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-5);
    margin: 0;
    padding: 0;
    list-style: none;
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
  figcaption {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
