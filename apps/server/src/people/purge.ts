// Removing an account for good (MU.2 stops here; MU.5 fills it). Disable first, purge as the explicit second step.
import { AppError } from '@seshatlas/core';
import type { AppContext } from '../context.js';

/**
 * MU.5 extracts the reading and entity purge code and calls it from here, then deletes the account's audit rows and ends with
 * `wal_checkpoint(TRUNCATE)`. Until then it throws, after `DELETE /api/people/:id` has passed every guard.
 */
export async function purgeAccount(_app: AppContext, _userId: string): Promise<void> {
  throw new AppError('NOT_IMPLEMENTED', {
    detail: 'Removing an account for good arrives with MU.5. Disable it for now.',
  });
}
