// What this server offers the Reverse engineer (docs/handoffs/mre-contracts.md section 8): the server runner exists only while
// the operator allows it (environment) AND the person has not switched it off (settings). Enforcement is server-side: every
// derive/estimate route asks `computeAvailable`; the web hiding the runner is a courtesy.
import { DEFAULT_COMPUTE_PERSON, RECTIFY_ENGINE_VERSION, RUNNER_PROVIDES } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { settingsDoc } from '../settings/store.js';
import { activePackRef } from './pack-choice.js';

export interface ComputeAvailability {
  available: boolean;
  operator_enabled: boolean;
  person_enabled: boolean;
  /** Who switched it off (the operator wins when both did), or null while it is available. */
  reason: 'operator' | 'person' | null;
}

export /*@m11*/async function computeAvailable(app: AppContext, userId: string): Promise<ComputeAvailability> {
  const operator_enabled = app.config.compute.enabled;
  const person_enabled = ((await settingsDoc(app, userId)).compute ?? DEFAULT_COMPUTE_PERSON).server;
  return {
    available: operator_enabled && person_enabled,
    operator_enabled,
    person_enabled,
    reason: !operator_enabled ? 'operator' : !person_enabled ? 'person' : null,
  };
}

export const capabilitiesHandlers = {
  'GET /api/rectify/capabilities': /*@m11*/async (_i, req) => {
    const userId = uid(req);
    const { available, operator_enabled, person_enabled } = await computeAvailable(req.app, userId);
    const limits = req.app.config.compute;
    return {
      engine_version: RECTIFY_ENGINE_VERSION,
      compute: {
        server: {
          available,
          operator_enabled,
          person_enabled,
          // Limits describe a server runner that can run; while it cannot, they are null.
          max_job_seconds: available ? limits.max_job_seconds : null,
          per_user_concurrent: available ? limits.per_user.concurrent : null,
          jobs_per_day: available ? limits.per_user.jobs_per_day : null,
        },
      },
      runners: {
        'browser-worker': [...RUNNER_PROVIDES['browser-worker']],
        ...(available ? { server: [...RUNNER_PROVIDES.server] } : {}),
      },
      active_pack: (await activePackRef(req.app, userId))?.ref ?? null,
    };
  },
} satisfies Partial<Handlers>;
