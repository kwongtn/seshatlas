// Test data for the report screens (tests only): records that pass the real response schemas. `ReportContent` is a strict object, so an
// extra key here would fail the fake API's parse; that is the point.
import type { ReportContent, ReportView } from '@seshatlas/core';
import { ids } from '../../../test/fixtures.js';
import { uid } from '../../llm/test-fixtures.svelte.js';

export const AT = '2026-11-19T10:00:00+08:00';
export const CLIENT_ID = uid('d', 1);
export const REPORT_ID = uid('b', 1);
export const IMG = '/api/decks/rws-1909%401/cards/major-18/image';

export function reportContent(over: Partial<ReportContent> = {}): ReportContent {
  return {
    title: 'Mira Chen · 2026-11-19',
    created_at: AT,
    practitioner_name: 'Mei Lin',
    client: { name: 'Mira Chen' },
    session: { occurred_at: AT, tz: 'Asia/Kuala_Lumpur', duration_min: 45, mode: 'online' },
    spread: {
      id: 'three-card',
      name: 'Three cards',
      positions: [
        {
          key: 'past',
          label: 'The past',
          card_key: 'major-18',
          orientation: 'upright',
          card_name: 'The Moon',
          image_ref: null,
        },
        {
          key: 'present',
          label: 'The present',
          card_key: 'swords-02',
          orientation: 'reversed',
          card_name: 'Two of Swords',
          image_ref: null,
        },
      ],
    },
    summary: 'We talked about the move and the pace of it.',
    interpretations: [
      { id: uid('c', 1), body: 'The **Moon** asks for patience.', position_key: null },
    ],
    disclaimers: [{ id: 'reflection', title: 'For reflection', body: 'Reflection only.' }],
    ...over,
  };
}

export function reportView(over: Partial<ReportView> = {}): ReportView {
  return {
    id: REPORT_ID,
    reading_id: ids.reading,
    entity_id: CLIENT_ID,
    template_version: 1,
    title: 'Mira Chen · 2026-11-19',
    content: reportContent(),
    created_at: AT,
    ...over,
  };
}
