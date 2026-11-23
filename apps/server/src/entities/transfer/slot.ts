// Entity transfer import (ET.2, ADR-0117): the instance's one import slot. An import buffers the upload, inflates it and parses
// every file of it, so at most one runs on an instance at a time, whoever asks. The dispatcher takes the slot before it reads the
// body (a second upload is answered 409 IMPORT_BUSY at once, before its bytes are buffered) and releases it in a `finally`.
import { AppError } from '@seshatlas/core';
import type { AppContext } from '../../context.js';

const running = new WeakSet<AppContext>();

/** Takes the slot, or throws IMPORT_BUSY. Call the returned function to release it (a second call does nothing). */
export function takeImportSlot(app: AppContext): () => void {
  if (running.has(app)) throw new AppError('IMPORT_BUSY');
  running.add(app);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    running.delete(app);
  };
}
