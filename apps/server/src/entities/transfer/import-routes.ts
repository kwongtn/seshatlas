// Entity transfer, the import half (ET.2, ADR-0117 section 4). `POST /api/entity-transfer/import`: access `own`, the owner's
// own file action, never an MCP tool (P7). One import at a time on the instance, a dry run included (slot.ts).
import { AppError } from '@seshatlas/core';
import type { Handlers } from '../../http/handlers.js';
import { uid } from '../../http/util.js';
import { runImport } from './commit.js';
import { TransferInvalid } from './zip-read.js';

const WHY: Record<TransferInvalid['reason'], string> = {
  NOT_A_ZIP: 'The file is not a zip this server can read, or it breaks a limit.',
  NO_MANIFEST:
    'transfer.yaml is missing: this is not an entity transfer file. Export the entry again with "Export for another instance".',
  MANIFEST: 'transfer.yaml does not match the files in the zip.',
  FILE: 'A file in the zip does not fit its format.',
  MISMATCH: 'The files in the zip do not agree with each other.',
  REFERENCE: 'A reading names an entry the zip does not hold.',
  ATTACHMENT: 'A photo in the zip does not match its record.',
};

export const transferImportHandlers = {
  'POST /api/entity-transfer/import': async ({ body }, req) => {
    // The instance's one import slot was taken by the dispatcher before the body was read (slot.ts).
    try {
      const bytes = new Uint8Array(await body.file.arrayBuffer());
      return await runImport(req.app, uid(req), bytes, body.options, body.dry_run === 'true');
    } catch (e) {
      // the problem names the kind of fault and, at most, the id of one file; never a path or any content
      if (e instanceof TransferInvalid)
        throw new AppError('TRANSFER_INVALID', {
          errors: [
            {
              code: e.reason,
              detail: WHY[e.reason],
              ...(e.file ? { pointer: `/${e.file}` } : {}),
            },
          ],
        });
      throw e;
    }
  },
} satisfies Partial<Handlers>;
