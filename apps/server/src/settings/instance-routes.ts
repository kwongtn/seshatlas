// `GET|PUT /api/instance-settings` (MU.1): admin only, enforced once by the dispatcher (`access: 'admin'`).
import type { Handlers } from '../http/handlers.js';
import { instanceDoc, saveInstance } from './instance.js';

export const instanceHandlers = {
  'GET /api/instance-settings': /*@m11*/async (_i, req) => await instanceDoc(req.app),
  'PUT /api/instance-settings': /*@m11*/async ({ body }, req) => await saveInstance(req.app, body),
} satisfies Partial<Handlers>;
