// How a chart record reads under "What has left the system about this entry" (ADR-0050, ADR-0073). A copy as Markdown keeps the
// words it always had; a picture saved as a file says so, and shows only what its `chart_ref` holds: the chart, the colours,
// the header and the date it was read at. Never a name, a place, birth data, a hash or a size.
import type { ChartRef, ExportRecord } from '@seshatlas/core';
import { t } from '../i18n/index.svelte.js';
import { destinationLabel, formatDate, languageName } from '../llm/labels.js';
import { CHART_TAB } from './copy.js';
import { KIND_LABEL } from './export.js';

export function chartRecordWords(
  rec: Pick<ExportRecord, 'destination' | 'prompt_ref'>,
  ref: ChartRef,
): { where: string; what: string } {
  if (rec.destination === 'file' && ref.format && ref.view)
    return {
      where: t('charts.export.record.format', { format: ref.format }),
      what: t('charts.export.record.what', {
        chart: t(KIND_LABEL[ref.view]),
        theme: ref.theme ?? '',
        header: ref.header ?? '',
        date: formatDate(ref.as_of),
      }),
    };
  return {
    where: destinationLabel(rec),
    what: t('entities.left.chartCopy', {
      chart: ref.providers.map((p) => t(CHART_TAB[p] ?? 'charts.title')).join(', '),
      date: formatDate(ref.as_of),
      language: languageName(ref.language),
    }),
  };
}
