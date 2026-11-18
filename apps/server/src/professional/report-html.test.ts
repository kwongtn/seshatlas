// The standalone report page of the subject export: every value escaped, no script, no external request.
import type { ReportContent } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { escapeHtml, renderReportHtml } from './report-html.js';

const HOSTILE = `<script>alert('x')</script> & "q" <img src=//evil.example/x>`;
const ESCAPED =
  '&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt; &amp; &quot;q&quot; &lt;img src=//evil.example/x&gt;';

const content = (over: Partial<ReportContent> = {}): ReportContent => ({
  title: 'Session report',
  created_at: '2026-10-31T17:48:00+08:00',
  practitioner_name: null,
  client: { name: 'Alex' },
  session: {
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    duration_min: null,
    mode: 'in_person',
  },
  spread: null,
  summary: null,
  interpretations: [],
  disclaimers: [],
  ...over,
});

describe('renderReportHtml', () => {
  it('escapes the five characters', () => {
    expect(escapeHtml(HOSTILE)).toBe(ESCAPED);
  });

  it('puts no value of the snapshot into the page unescaped', () => {
    const html = renderReportHtml(
      content({
        title: HOSTILE,
        practitioner_name: HOSTILE,
        client: { name: HOSTILE },
        session: {
          occurred_at: HOSTILE,
          tz: HOSTILE,
          duration_min: 5,
          mode: HOSTILE as 'online',
          fee: { amount: 1.5, currency: 'MYR' },
        },
        spread: {
          id: HOSTILE,
          name: HOSTILE,
          positions: [
            {
              key: HOSTILE,
              label: null,
              card_key: null,
              orientation: HOSTILE,
              card_name: HOSTILE,
              image_ref: HOSTILE,
            },
          ],
        },
        summary: HOSTILE,
        interpretations: [{ id: 'i1', body: HOSTILE, position_key: HOSTILE }],
        followups: [{ text: HOSTILE }],
        disclaimers: [{ id: HOSTILE, title: HOSTILE, body: HOSTILE }],
      }),
    );
    expect(html).not.toMatch(/<(script|img|link|iframe|object|embed|a|form|base|svg)\b/i);
    expect(html).not.toContain(HOSTILE);
    expect(html.split(ESCAPED).length - 1).toBeGreaterThanOrEqual(10);
    expect(html).not.toMatch(/https?:|url\(|@import|<style[^>]*src/i);
    expect(html).toContain('1.50 MYR');
  });

  it('is a complete standalone document with the policy that forbids everything but inline style', () => {
    const html = renderReportHtml(content());
    expect(html.startsWith('<!doctype html>\n<html lang="en">')).toBe(true);
    expect(html).toContain(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    );
    expect(html).toContain('<meta charset="utf-8">');
    // Optional sections stay out when there is nothing to show.
    for (const absent of ['Summary', 'Interpretation', 'Follow-ups', 'Duration', 'Fee'])
      expect(html).not.toContain(absent);
  });
});
