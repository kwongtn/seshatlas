// The 八字 stack's only network file: `POST /api/learn/flow` (ADR-0094) and nothing else. POST, so Cache Storage never holds a body with a
// typed birth in it (the service worker ignores every non-GET); the response is checked against the contract; the session's CSRF token is
// sent, and a stale one is refreshed once. Failures come back as data, in the kinds the stack can say in words. The server is never asked
// for anything finer than a 时辰 (plan 5.4: 八字 stops at the hour pillar).
import { type BaziFlow, CSRF_HEADER, LearnFlow, type LearnFlowBody } from '@seshatlas/core';
import { session } from '../../api/client.svelte.js';
import { learnLink } from '../link.svelte.js';

export type FetchError =
  /** The server could not be reached (no network, the server is down). */
  | { kind: 'offline' }
  /** 429: wait `retryAfterS` seconds. */
  | { kind: 'rate_limited'; retryAfterS: number }
  /** A refusal with a code the server defines: `GENDER_REQUIRED`, `DATE_OUT_OF_RANGE`, `LONGITUDE_REQUIRED` ... */
  | { kind: 'typed'; code: string; status: number }
  /** Anything else: an unreadable answer, a 5xx. */
  | { kind: 'server'; status: number };

export type FlowResult = { ok: true; flow: BaziFlow } | { ok: false; error: FetchError };
export type FlowFetcher = (body: LearnFlowBody, signal: AbortSignal) => Promise<FlowResult>;

interface ProblemBody {
  code?: unknown;
  errors?: { code?: unknown }[];
}

async function post(body: LearnFlowBody, signal: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, application/problem+json',
  };
  const token = session.info?.csrf_token;
  if (token) headers[CSRF_HEADER] = token;
  return fetch('/api/learn/flow', {
    method: 'POST',
    headers,
    credentials: 'same-origin',
    body: JSON.stringify(body),
    signal,
  });
}

/** Rethrows an abort (the caller asked for it); every other failure of the network is "offline". */
export const fetchFlow: FlowFetcher = async (body, signal) => {
  try {
    let res = await post(body, signal);
    if (res.status === 403) {
      // The session rotated: take the new token and send the request once more (the server refused it before doing anything).
      await session.refresh();
      res = await post(body, signal);
    }
    learnLink.heard(true);
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after'));
      return {
        ok: false,
        error: { kind: 'rate_limited', retryAfterS: Number.isFinite(wait) && wait > 0 ? wait : 5 },
      };
    }
    const json: unknown = await res.json().catch(() => undefined);
    if (res.ok) {
      const parsed = LearnFlow.safeParse(json);
      if (parsed.success && 'flow' in parsed.data && parsed.data.chart === 'bazi')
        return { ok: true, flow: parsed.data.flow };
      return { ok: false, error: { kind: 'server', status: res.status } };
    }
    const p = (json ?? {}) as ProblemBody;
    const code = p.errors?.[0]?.code ?? p.code;
    return typeof code === 'string'
      ? { ok: false, error: { kind: 'typed', code, status: res.status } }
      : { ok: false, error: { kind: 'server', status: res.status } };
  } catch (e) {
    if (signal.aborted) throw e;
    learnLink.heard(false);
    return { ok: false, error: { kind: 'offline' } };
  }
};
