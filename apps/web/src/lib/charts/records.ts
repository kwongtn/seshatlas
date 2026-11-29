// How a chart record reads under "What has left the system about this entry" (ADR-0050, ADR-0073). A copy as Markdown keeps the
// words it always had; a picture saved as a file says so, and shows only what its `chart_ref` holds: the chart, the colours,
// the header and the date it was read at. Never a name, a place, birth data, a hash or a size.
import type { ChartRef, ExportRecord } from '@seshatlas/core';
import { isPackKind } from '@seshatlas/core/chartviz';
import { t } from '../i18n/index.svelte.js';
import { destinationLabel, formatDate, languageName } from '../llm/labels.js';
import { chartTabKey } from './copy.js';
import { KIND_LABEL } from './export.js';

export function chartRecordWords(
  rec: Pick<ExportRecord, 'destination' | 'prompt_ref'>,
  ref: ChartRef,
): { where: string; what: string; state?: 'diagram_pack_not_installed' } {
  if (rec.destination === 'file' && ref.format && ref.view) {
    const common = {
      theme: ref.theme ?? '',
      header: ref.header ?? '',
      date: formatDate(ref.as_of),
    };
    const where = t('charts.export.record.format', { format: ref.format });
    // A picture of a diagram pack (ADR-0132): no pack can be installed in this build, so it is always "not installed". The record
    // still reads: the pack and the kind are ids, never a name or a place (the plugin build shows the pack's own name when it is there).
    if (isPackKind(ref.view))
      return {
        where,
        what: t('charts.export.record.packMissing', {
          ...common,
          pack: ref.pack ? `${ref.pack.id}@${ref.pack.version}` : ref.view,
        }),
        state: 'diagram_pack_not_installed',
      };
    return {
      where,
      what: t('charts.export.record.what', { ...common, chart: t(KIND_LABEL[ref.view]) }),
    };
  }
  return {
    where: destinationLabel(rec),
    what: t('entities.left.chartCopy', {
      chart: ref.providers.map((p) => t(chartTabKey(p))).join(', '),
      date: formatDate(ref.as_of),
      language: languageName(ref.language),
    }),
  };
}
