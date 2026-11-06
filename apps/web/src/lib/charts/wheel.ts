// Geometry and small tables for the natal chart wheel (ChartWheel.svelte). The pure geometry (angles, sector paths,
// label layout, short names, aspect kinds) lives in core now, so the scene builder, the server exports and this
// component share one set of numbers (ADR-0064); it is re-exported here so the imports below stay as they were.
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
} from '@seshatlas/core/chartviz';

/** Text-presentation selector: stops phones from drawing the zodiac and planet signs as colour emoji. */
const T = '︎';
export const SIGN_GLYPHS = [
  '♈',
  '♉',
  '♊',
  '♋',
  '♌',
  '♍',
  '♎',
  '♏',
  '♐',
  '♑',
  '♒',
  '♓',
].map((g) => g + T);
export const BODY_GLYPHS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries({
    sun: '☉',
    moon: '☽',
    mercury: '☿',
    venus: '♀',
    mars: '♂',
    jupiter: '♃',
    saturn: '♄',
    uranus: '♅',
    neptune: '♆',
    pluto: '♇',
    north_node: '☊',
    south_node: '☋',
    lilith: '⚸',
    chiron: '⚷',
    ceres: '⚳',
    pallas: '⚴',
    juno: '⚵',
    vesta: '⚶',
  }).map(([id, g]) => [id, g + T]),
);
