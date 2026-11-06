// Backup routes (SPEC §14.2). The nightly run itself is the scheduler (jobs/scheduler.ts).
import type { Handlers } from '../http/handlers.js';
import { backupStatus, runBackup } from './run.js';

export const jobHandlers = {
  'GET /api/backups': (_i, req) => backupStatus(req.app),
  'POST /api/backups/run': (_i, req) => runBackup(req.app, 'manual'),
} satisfies Partial<Handlers>;
