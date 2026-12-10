// The Hono application: ops probes, the /api dispatcher over the route contract, the web build.
import { AppError } from '@seshatlas/core';
import { Hono } from 'hono';
import { aboutHandlers, mountLicense } from './about.js';
import { accountHandlers } from './account/routes.js';
import { annotationHandlers } from './annotations/routes.js';
import { attachmentHandlers } from './attachments/routes.js';
import { authHandlers } from './auth/routes.js';
import { sessionHandlers } from './auth/sessions.js';
import { chartStyleHandlers } from './context/chart-style-routes.js';
import { contextHandlers } from './context/routes.js';
import type { AppContext } from './context.js';
import { isRetryable } from './db/exec.js';
import { diagramHandlers } from './diagrams/routes.js';
import { entityHandlers } from './entities/routes.js';
import { transferImportHandlers } from './entities/transfer/import-routes.js';
import { transferExportHandlers } from './entities/transfer/routes.js';
import { ephemerisHandlers } from './ephemeris/status.js';
import { glyphHandlers } from './glyphs/routes.js';
import { guideHandlers } from './guides/routes.js';
import { createDispatcher, loggedPath, problemResponse, toProblem } from './http/dispatch.js';
import type { Handlers } from './http/handlers.js';
import { requestFacts } from './http/request.js';
import { applySecurityHeaders } from './http/security.js';
import { serveWeb } from './http/static.js';
import { jobHandlers } from './jobs/routes.js';
import { learnHandlers } from './learn/routes.js';
import { llmHandlers } from './llm/routes.js';
import { lookupHandlers } from './lookup/routes.js';
import { mountMcp } from './mcp/http.js';
import { queueHandlers } from './mcp/queue.js';
import { mirrorHandlers } from './mirror/routes.js';
import { oauthApiHandlers } from './oauth/api.js';
import { mountOAuth } from './oauth/routes.js';
import { personalPromptHandlers } from './packs/personal-prompts.js';
import { packHandlers } from './packs/routes.js';
import { peopleHandlers } from './people/routes.js';
import { consentTextHandlers } from './professional/consent-texts.js';
import { lifecycleHandlers } from './professional/lifecycle.js';
import { reportHandlers } from './professional/reports.js';
import { readingHandlers } from './readings/routes.js';
import { rectifyHandlers } from './rectify/routes.js';
import { searchHandlers } from './search/routes.js';
import { instanceHandlers } from './settings/instance-routes.js';
import { settingsHandlers } from './settings/routes.js';
import { storageHandlers } from './settings/storage.js';
import { statsHandlers } from './stats/routes.js';

export const handlers: Handlers = {
  ...aboutHandlers,
  ...authHandlers,
  ...sessionHandlers,
  ...jobHandlers,
  ...lookupHandlers,
  ...settingsHandlers,
  ...packHandlers,
  ...guideHandlers,
  ...annotationHandlers,
  ...personalPromptHandlers,
  ...readingHandlers,
  ...searchHandlers,
  ...llmHandlers,
  ...attachmentHandlers,
  ...mirrorHandlers,
  ...entityHandlers,
  ...transferExportHandlers,
  ...transferImportHandlers,
  ...statsHandlers,
  ...contextHandlers,
  ...chartStyleHandlers,
  ...diagramHandlers,
  ...ephemerisHandlers,
  ...glyphHandlers,
  ...learnHandlers,
  ...oauthApiHandlers,
  ...queueHandlers,
  ...rectifyHandlers,
  ...consentTextHandlers,
  ...reportHandlers,
  ...lifecycleHandlers,
  ...instanceHandlers,
  ...storageHandlers,
  ...peopleHandlers,
  ...accountHandlers,
};

export function createApp(app: AppContext): Hono {
  const web = new Hono();
  const dispatch = createDispatcher(app, handlers);

  web.use(async (c, next) => {
    const started = performance.now();
    await next();
    const path = new URL(c.req.url).pathname;
    // Health probes arrive every few seconds; keep them out of the info log.
    app.log[path === '/healthz' || path === '/readyz' ? 'debug' : 'info'](
      {
        method: c.req.method,
        path: loggedPath(path),
        status: c.res.status,
        ms: Math.round(performance.now() - started),
      },
      'request',
    );
  });

  web.get('/healthz', (c) => c.json({ status: 'ok' }));
  web.get('/readyz', async (c) => {
    try {
      await app.db.ping();
      if (app.packs.ofKind('deck').length === 0) throw new Error('no decks installed');
      return c.json({ status: 'ready' });
    } catch (e) {
      if (isRetryable(e)) return toProblem(app, c, e); // the database is down: the boundary answers, with Retry-After
      app.log.warn({ err: e }, 'not ready');
      return c.json({ status: 'not_ready' }, 503);
    }
  });

  mountLicense(web, app);
  mountOAuth(web, app);
  mountMcp(web, app);

  web.all('/api', dispatch);
  web.all('/api/*', dispatch);

  web.on(['GET', 'HEAD'], '*', async (c) => {
    const { secure } = requestFacts(app, c);
    let res: Response;
    try {
      if (!app.config.webDir) throw new AppError('NOT_FOUND');
      res = await serveWeb(app.config.webDir, c);
    } catch (e) {
      res = toProblem(app, c, e);
    }
    applySecurityHeaders(res.headers, secure);
    return res;
  });
  web.all('*', (c) => {
    const res = problemResponse(new AppError('METHOD_NOT_ALLOWED'), { allow: 'GET, HEAD' });
    applySecurityHeaders(res.headers, requestFacts(app, c).secure);
    return res;
  });
  web.onError((e, c) => toProblem(app, c, e));
  return web;
}
