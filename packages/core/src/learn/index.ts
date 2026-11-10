export {
  type AngleSample,
  type AngleSeries,
  type AngleSeriesInput,
  findBreaks,
  HOUSE_CURVE_LIMIT,
  makeAngleSeries,
  type SeriesProblem,
  type SeriesResult,
  sampleAngleSeries,
  unwrapAngles,
  wrap360,
} from './interpolate.js';
export {
  checkSliceRule,
  DEFAULT_SLICE_RULE,
  SLICE_SHI_SECONDS,
  type Slice,
  type SliceInput,
  type SliceLayerRule,
  type SliceRule,
  type SliceTables,
  sliceAt,
} from './slices.js';
