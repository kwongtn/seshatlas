// First-run setup code (ADR-0014). Whoever reaches a fresh instance first could otherwise claim it,
// so unless the request is plainly local development, setup needs the one-time code the server
// prints at boot (or the operator's SESHATLAS_SETUP_TOKEN).
import { AppError } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { rateLimited } from '../http/dispatch.js';
import { peerIp, type Req } from '../http/request.js';
import { hasPassphrase } from './accounts.js';
import { randomHex, safeEqual } from './crypto.js';

const LOOPBACK = /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/;
const LOOPBACK_PEER = /^(127(\.\d{1,3}){3}|::1|::ffff:127(\.\d{1,3}){3})$/;

/** Plain local development: no production mode, no https URL, loopback Host and peer, no proxy. */
function isLocalDev(req: Req): boolean {
  const { config } = req.app;
  if (config.env === 'production' || config.publicUrl?.protocol === 'https:') return false;
  if (config.setupToken) return false;
  if (!LOOPBACK.test(req.url.hostname)) return false; // a DNS-rebinding page arrives with its own Host
  const peer = peerIp(req.c);
  if (peer !== undefined && !LOOPBACK_PEER.test(peer)) return false; // in-process tests have no socket
  return !req.c.req.header('x-forwarded-for') && !req.c.req.header('forwarded');
}

export function setupCodeRequired(req: Req): boolean {
  return !isLocalDev(req);
}

/** At boot: while nobody has set up, hold a setup code and print a generated one once. */
export /*@m11*/async function prepareSetup(app: AppContext): Promise<void> {
  if (await hasPassphrase(app.db)) {
    app.setupCode = null;
    return;
  }
  if (app.setupCode) return;
  if (app.config.setupToken) {
    app.setupCode = app.config.setupToken;
    app.log.warn('Seshatlas is not set up yet; setup needs the code in SESHATLAS_SETUP_TOKEN');
    return;
  }
  app.setupCode = randomHex(10).replace(/(.{4})(?=.)/g, '$1-');
  app.log.warn(
    `Seshatlas is not set up yet. Setup code (needed unless you open it on localhost in development): ${app.setupCode}`,
  );
}

/** Throws unless setup may go ahead; throttled per address like login. */
export function checkSetupCode(req: Req, presented: string | undefined): void {
  if (!setupCodeRequired(req)) return;
  const { app } = req;
  const key = `setup:${req.ip}`;
  const wait = app.throttle.attempt(key, app.clock());
  if (wait > 0) throw rateLimited(wait);
  if (!app.setupCode || presented === undefined || !safeEqual(presented.trim(), app.setupCode))
    throw new AppError('SETUP_CODE_INVALID');
  app.throttle.succeed(key);
}
