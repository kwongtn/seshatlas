// Context providers (SPEC §12.1–12.3): deterministic calendar and sky facts. Owner: stats agent.

export {
  type BaziChartDataUsed,
  type BaziCycle,
  type BaziOptions,
  type BaziPayload,
  type BaziPillar,
  type BaziResolved,
  baziDataKey,
  baziFacts,
  baziOptionsOf,
  baziSchool,
  ELEMENTS,
  type Element,
  resolveBaziOptions,
  tenGod,
} from './bazi.js';
export {
  type BaziFlow,
  type BaziFlowChart,
  type BaziFlowDaYun,
  type BaziFlowItem,
  type BaziFlowOptions,
  baziFlow,
  type FlowPillar,
  MAX_BAZI_FLOW_INSTANTS,
} from './bazi-flow.js';
export {
  type BaziVariables,
  baziVariables,
  elementIn,
  renderBaziBody,
  tenGodIn,
} from './bazi-render.js';
export {
  type BirthFacts,
  type ChartCheck,
  ChartError,
  type ChartErrorCode,
  chartApplicability,
  LIB_VERSIONS,
} from './chart.js';
export {
  type ChartDataIssues,
  type DataProblem,
  type I18nName,
  pickSchool,
  type SchoolBase,
} from './chart-data.js';
export {
  type BaziChartData,
  type BaziConventions,
  type BaziSchool,
  baziDataIssues,
  type HiddenStemTable,
  type NayinTable,
  parseBaziData,
  type StageTable,
  TEN_GODS,
  type TenGodTable,
} from './chart-data-bazi.js';
export {
  AUXILIARY_STARS,
  BRIGHTNESS_LABELS,
  type Brightness,
  type BrightnessTable,
  MINOR_STARS,
  type MutagenTable,
  type PlacementRule,
  parseZiweiData,
  type RuleSet,
  SOURCES,
  type Source,
  type Start,
  type ZiweiChartData,
  type ZiweiConventions,
  type ZiweiSchool,
  ziweiDataIssues,
} from './chart-data-ziwei.js';
export {
  AYANAMSAS,
  type Ayanamsa,
  BACKEND_BODIES,
  type BackendBody,
  type BodyResult,
  degradedBackend,
  type EphemerisBackend,
  getEphemerisBackend,
  HOUSE_SYSTEMS,
  type HouseSystem,
  type HousesResult,
  julianDay,
  msOfJulianDay,
  setEphemerisBackend,
  type UnavailableReason,
} from './ephemeris.js';
export {
  type LunarMonthKey,
  type LunarPayload,
  lunarFacts,
  lunarMonthOf,
  monthName as lunarMonthName,
  type SolarTermAt,
} from './lunar.js';
export { renderLunarBody, solarTermEn } from './lunar-render.js';
export {
  MOON_OCTANTS,
  type MoonOctant,
  type MoonPayload,
  moonFacts,
  moonOctant,
  moonOctantAt,
  moonPhaseAngle,
  ZODIAC_SIGNS,
  type ZodiacSign,
} from './moon.js';
export { renderMoonBody } from './moon-render.js';
export {
  baziProvider,
  CONTEXT_PROVIDER_IDS,
  DEFAULT_CONTEXT_PROVIDERS,
  getProvider,
  lunarProvider,
  moonProvider,
  parseProviderList,
  READING_PROVIDER_IDS,
  westernAstrologyProvider,
  ziweiProvider,
} from './registry.js';
export {
  type ContextSnapshotDraft,
  computeSnapshot,
  inputHash,
  SNAPSHOT_LOCALES,
  snapshotContextText,
} from './snapshot.js';
export {
  type AspectName,
  type ChartLanguage,
  type ContextProvider,
  type ProviderInput,
  type ProviderOptions,
  type ProviderRequirement,
  providerFooter,
} from './types.js';
export {
  ASPECT_ANGLES,
  aspectBetween,
  type BodyPosition,
  DEFAULT_ORBS,
  eclipticLongitude,
  type HouseCusp,
  isRetrograde,
  type Missing,
  positionsAt,
  resolveOrbs,
  resolveWesternOptions,
  WESTERN_BODIES,
  type WesternAspect,
  type WesternBody,
  type WesternHouses,
  type WesternNatal,
  type WesternOptions,
  type WesternPayload,
  westernCacheKey,
  westernFacts,
} from './western.js';
export {
  type AspectDef,
  type BodyDef,
  type BodyGroup,
  type Names,
  type OrbPreset,
  parseWesternData,
  readWesternData,
  WESTERN_ANGLE_IDS,
  WESTERN_PLANET_IDS,
  WESTERN_POINT_IDS,
  type WesternData,
  type WesternPointId,
  westernDataProblems,
} from './western-data.js';
export { DEFAULT_WESTERN_DATA } from './western-defaults.js';
export {
  renderWesternBody,
  type WesternVariables,
  westernVariables,
} from './western-render.js';
export {
  resolveZiweiOptions,
  timeIndexOf,
  trueSolarShiftSeconds,
  type ZiweiAstrolabe,
  type ZiweiChartDataUsed,
  type ZiweiHoroscope,
  type ZiweiOptions,
  type ZiweiPalace,
  type ZiweiPayload,
  type ZiweiPeriod,
  type ZiweiStar,
  ziweiDataKey,
  ziweiFacts,
  ziweiSchool,
} from './ziwei.js';
export type { PlacementChange } from './ziwei-apply.js';
export { renderZiweiBody, type ZiweiVariables, ziweiVariables } from './ziwei-render.js';
