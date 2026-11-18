// Instance routes (MU.1, docs/handoffs/mu-contracts.md section 4, ADR-0116). Spread into `routes` (routes.ts). Admin only:
// the dispatcher answers 403 ADMIN_ONLY to every other role, before the handler runs.
import { InstanceSettings, InstanceSettingsInput } from './views/instance.js';

export const instanceRoutes = {
  'GET /api/instance-settings': {
    summary: 'The instance settings: backups, default zone and language, quota, MCP availability.',
    auth: 'session',
    csrf: false,
    access: 'admin',
    response: InstanceSettings,
    errors: ['ADMIN_ONLY'],
  },
  'PUT /api/instance-settings': {
    summary:
      'Change instance settings; a field left out keeps its value. The backup fields are also shown in `GET /api/settings`.',
    auth: 'session',
    csrf: true,
    access: 'admin',
    body: InstanceSettingsInput,
    response: InstanceSettings,
    errors: ['ADMIN_ONLY'],
  },
} as const;
