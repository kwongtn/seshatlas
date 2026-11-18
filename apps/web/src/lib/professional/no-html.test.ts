// M9 W3: every value of a report and of the client cards is rendered as text. No source of this slice may use {@html}
// (the Markdown of an interpretation goes through the app's own safe renderer, which never does either).
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob(
  [
    './**/*.svelte',
    '../../routes/readings/*/report/**/*.svelte',
    '../entities/EntityPurgeDialog.svelte',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('the Professional report and lifecycle sources', () => {
  it('reads the sources it means to check', () => {
    const names = Object.keys(sources).join(' ');
    for (const part of [
      'ReportSheet',
      'ReportPrint',
      'ReportBuilder',
      'RetentionBanner',
      'ClientAuditCard',
      'SubjectAccessCard',
      'report/+page',
      'report/[rid]/+page',
    ])
      expect(names, part).toContain(part);
  });

  it('never uses {@html}', () => {
    for (const [file, text] of Object.entries(sources)) expect(text, file).not.toContain('{@html');
  });
});
