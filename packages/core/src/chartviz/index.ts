// The chart scene: a pure, deterministic, browser-safe model of a chart picture (ADR-0064). Build a scene from a
// payload (`buildWesternScene`), then draw it with Svelte or print it with `sceneToSvg`. No DOM, no randomness.

export {
  BAZI_ELEMENT_KEY,
  BAZI_STRINGS_EN,
  type BaziSceneOptions,
  type BaziStrings,
  buildBaziPillarsScene,
  buildBaziSkyScene,
} from './bazi.js';
export {
  baziSkyRows,
  locate,
  MONTH_BRANCHES,
  SKY_BODIES,
  SKY_R,
  type Sky,
  type SkyBody,
  type SkyRow,
  SOLAR_TERMS,
  sectorStart,
  skyAngle,
  skyOf,
  termLongitude,
  tropical,
} from './bazi-sky.js';
export {
  type ExportHeaderStrings,
  type ExportKind,
  type ExportLanguage,
  type ExportStrings,
  exportStrings,
} from './export-strings.js';
export {
  type AspectKind,
  aspectKind,
  CX,
  CY,
  layoutBodies,
  MAJOR_ASPECTS,
  norm360,
  polar,
  R,
  radialLabel,
  SIZE,
  sectorPath,
  shortName,
  wheelAngle,
} from './geometry.js';
export {
  GLYPH_BOX,
  GLYPH_KEYS,
  GLYPH_STROKE,
  glyphPath,
  glyphStroke,
  hasGlyph,
  withGlyphs,
} from './glyphs.js';
export { type HeaderLine, withFooter, withHeader, wrapText } from './header.js';
export { MAX_PATH_BYTES, MAX_PATH_SEGMENTS, pathDataProblem } from './path-data.js';
export {
  type CircleNode,
  type Density,
  type GroupNode,
  LAYER_NAMES,
  type Layer,
  type LayerName,
  type LineNode,
  makeScene,
  type PathNode,
  type RectNode,
  type Role,
  type Scene,
  SceneError,
  type SceneErrorCode,
  type SceneNode,
  sceneKeys,
  type TextNode,
  walkNodes,
} from './scene.js';
export {
  aspectLook,
  type ChartStyle,
  type ChartStyleParts,
  chartStyleProblems,
  contrastRatio,
  DEFAULT_CHART_STYLE,
  DEFAULT_LAYOUT,
  LABEL_KEYS,
  LAYOUT_SPEC,
  type Layout,
  type LayoutValue,
  layoutOf,
  type Palette,
  paletteContrastProblems,
  parseChartStyle,
  type Rings,
  resolveChartStyle,
  ringsOf,
  STYLE_FILES,
  scaleStrokes,
  styled,
  toneProp,
  withLabels,
} from './style.js';
export {
  FONT_STACK,
  MAX_BYTES,
  MAX_NODES,
  MAX_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  type SvgOptions,
  sceneToSvg,
  type TextOutliner,
} from './svg.js';
export { isTone, THEMES, type Theme, TONE_PALETTE, TONE_VAR, TONES, type Tone } from './tones.js';
export {
  ASPECT_STYLE,
  buildWesternScene,
  WESTERN_STRINGS_EN,
  type WesternSceneOptions,
  type WesternStrings,
} from './western.js';
export {
  WESTERN_ELEMENTS,
  WESTERN_MODALITIES,
  type WesternCounts,
  type WesternElement,
  type WesternModality,
  westernCounts,
  westernElementKey,
  westernModalityKey,
} from './western-counts.js';
export {
  type AspectGrid,
  type AspectGridOptions,
  buildAspectGridScene,
  GRID_CELL,
  type GridCell,
  gridSize,
  westernAspectGrid,
} from './western-grid.js';
export {
  DEFAULT_WESTERN_LAYERS,
  resolveLayers,
  WESTERN_LAYERS,
  type WesternLayer,
  type WesternLayerChoice,
} from './western-layers.js';
export { asOfDate, TRANSIT_DASH, TRANSIT_PAD } from './western-transit.js';
export {
  buildZiweiScene,
  type Flying,
  flyingTransformations,
  type MutagenKind,
  palaceBranch,
  sanFangSiZheng,
  ZIWEI_CELL_H,
  ZIWEI_CELL_W,
  ZIWEI_PALACE_CELL,
  ZIWEI_PERIODS,
  ZIWEI_STRINGS_EN,
  type ZiweiPeriodName,
  type ZiweiSceneOptions,
  type ZiweiStrings,
} from './ziwei.js';
