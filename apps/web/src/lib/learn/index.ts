// The controls kit of the learners' section (M8.5 L4, ADR-0092). Reusable building blocks only: no route, no nav entry, no
// network. L5 (Western lab), L6 (time stack) and L8 (the /learn route) build on these.

export { default as AxisSlider } from './AxisSlider.svelte';
export { Announcer, LIVE_ANNOUNCE_GAP_MS } from './announcer.svelte.js';
export {
  civilFromDay,
  dayNumber,
  decimalsOf,
  formatIsoDate,
  formatTimeOfDay,
  parseIsoDate,
  parseNumber,
  parseTimeOfDay,
  roundTo,
} from './axis-format.js';
export { default as ClockReadout } from './ClockReadout.svelte';
export { type Clock, realClock, viewerZone } from './clock.js';
export { createFrameLoop, type FrameHost, type FrameLoop } from './frame-loop.js';
export { default as GranularitySelector } from './GranularitySelector.svelte';
export {
  announcesLiveChange,
  CADENCE_MS,
  type Cadence,
  CONTROLS,
  type ControlId,
  type ControlPlan,
  cadenceOf,
  EXTENSION_UNITS,
  FACTS,
  type Fact,
  fallbackUnit,
  finerThanDay,
  isExtensionUnit,
  isUnit,
  type Known,
  planView,
  type ReasonKey,
  UNITS,
  type Unit,
  type UnitPlan,
  VIEWS,
  type View,
  type ViewPlan,
  viewForUnit,
} from './granularity.js';
export { default as LiveControls } from './LiveControls.svelte';
export { default as LiveRegion } from './LiveRegion.svelte';
export { createMotion, Motion, motion } from './motion.svelte.js';
export { default as ReduceMotionSwitch } from './ReduceMotionSwitch.svelte';
export {
  type ControlBounds,
  createFragmentWriter,
  decodeScene,
  encodeScene,
  FRAGMENT_VERSION,
  freezeScene,
  MAX_FRAGMENT,
  type SceneState,
  type SceneTimeState,
} from './scene-fragment.js';
export {
  type LiveLayers,
  type LiveMode,
  SceneTime,
  type SceneTimeOptions,
  type TickEvent,
  type TickReason,
} from './scene-time.svelte.js';
export { createSettle, SETTLE_MS, type Settle } from './settle.js';
export {
  type Ease,
  type EaseName,
  easings,
  lerp,
  makeTween,
  shortestTurn,
  type Tween,
} from './tween.js';
export { documentVisibility, type Visibility } from './visibility.js';
