// M9 Professional responses (docs/handoffs/m9-contracts.md sections 3, 5, 6, 8). The storage and write forms are in
// `domain/professional.ts`. Every route here is a cookie-session route and is scoped by the owner (`// M9: scoped by uid`).
import { z } from 'zod';
import { Timestamp } from '../../domain/common.js';
import {
  ClientAuditItem,
  ConsentText,
  ReportContent,
  RetentionRow,
} from '../../domain/professional.js';
import { count } from '../../domain/wire.js';
import { Id } from '../../ids.js';
import { page, pageQueryShape } from './readings.js';

/** One version of the consent text, `body` included. */
export const ConsentTextView = ConsentText;
export type ConsentTextView = ConsentText;

/** `GET /api/consent-texts`: newest version first. */
export const ConsentTextList = z.object({ items: z.array(ConsentTextView) });
export type ConsentTextList = z.infer<typeof ConsentTextList>;

/** A stored report: the frozen snapshot and the template version that drew it. */
export const ReportView = z.object({
  id: Id,
  reading_id: Id,
  /** The client the report is for. */
  entity_id: Id,
  template_version: z.int().min(1),
  title: z.string(),
  content: ReportContent,
  created_at: Timestamp,
});
export type ReportView = z.infer<typeof ReportView>;

/** `GET /api/readings/:id/reports`: newest first. */
export const ReportList = z.object({ items: z.array(ReportView) });
export type ReportList = z.infer<typeof ReportList>;

/** A report was deleted for good (audit `report.delete`). */
export const ReportDeleted = z.object({ id: Id });

/** `GET /api/clients/retention`, computed live. `upcoming` is due within the next 60 days. */
export const RetentionList = z.object({
  due: z.array(RetentionRow),
  upcoming: z.array(RetentionRow),
});
export type RetentionList = z.infer<typeof RetentionList>;

/** `GET /api/entities/:id/audit`; keyset cursor on `(at, id)`. */
export const ClientAuditQuery = z.strictObject({
  cursor: pageQueryShape.cursor,
  limit: count(1, 200).default(50),
});
export const ClientAuditPage = page(ClientAuditItem);
export type ClientAuditPage = z.infer<typeof ClientAuditPage>;
