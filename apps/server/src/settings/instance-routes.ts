// `GET|PUT /api/instance-settings` (MU.1): admin only, enforced once by the dispatcher (`access: 'admin'`).
import type { Handlers } from '../http/handlers.js';
import { instanceDoc, saveInstance } from './instance.js';

export const instanceHandlers = {
  'GET /api/instance-settings': (_i, req) => instanceDoc(req.app),
  'PUT /api/instance-settings': ({ body }, req) => saveInstance(req.app, body),
} satisfies Partial<Handlers>;
