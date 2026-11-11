// MRE soft/ziwei: the 紫微 流年四化 technique (brief SO3, docs/handoffs/mre-SO3-status.md). Replaces SO1's stub whole.
// Usage by the soft stage (SO5): `const charts = await prepareZiweiCharts(input, hooks)`, then `ziweiLiunianSihua(charts)` is the
// `SoftPredicateFn` of every selected technique whose tradition is `ziwei`; `charts.made` and `charts.skipped` fill `DeriveResult.charts`.
export {
  NO_CHARTS,
  prepareZiweiCharts,
  type ZiweiChartKey,
  type ZiweiCharts,
  type ZiweiDigest,
  ziweiChartId,
  ziweiChartKeys,
} from './charts.js';
export { flowYearStems, ziweiLiunianSihua } from './liunian.js';
