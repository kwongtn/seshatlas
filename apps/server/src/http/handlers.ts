// Handler typing over the route contract: a missing or mistyped route fails to compile in app.ts.
import type { RouteInput, RouteKey, RouteOutput } from '@seshatlas/core';
import type { Req } from './request.js';

export type Handler<K extends RouteKey> = (
  input: RouteInput<K>,
  req: Req,
) => Promise<RouteOutput<K> | Response> | RouteOutput<K> | Response;

export type Handlers = { [K in RouteKey]: Handler<K> };
