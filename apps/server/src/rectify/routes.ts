// MRE route handlers (docs/handoffs/mre-contracts.md section 6): one file per area, spread here. Frozen after S1: an owner
// replaces its area file whole and keeps the export name used below.
import { adoptHandlers } from './adopt.js';
import { capabilitiesHandlers } from './capabilities.js';
import { caseTrashHandlers } from './case-trash.js';
import { casesHandlers } from './cases.js';
import { deriveHandlers } from './derive.js';
import { rectifyPackHandlers } from './pack.js';
import { revisionsHandlers } from './revisions.js';
import { summaryHandlers } from './summary.js';

export const rectifyHandlers = {
  ...capabilitiesHandlers,
  ...casesHandlers,
  ...caseTrashHandlers,
  ...revisionsHandlers,
  ...summaryHandlers,
  ...rectifyPackHandlers,
  ...deriveHandlers,
  ...adoptHandlers,
};
