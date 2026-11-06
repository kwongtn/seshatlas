// Types derived from the route table, for the server (handler inputs and outputs) and the client.
import type { z } from 'zod';
import type { RouteKey, Routes } from './routes.js';

type Part = 'params' | 'query' | 'body';
type SchemaOf<K extends RouteKey, P extends Part> =
  Routes[K] extends Record<P, infer S extends z.ZodType> ? S : never;
type Out<S> = [S] extends [never] ? undefined : S extends z.ZodType ? z.output<S> : undefined;

/** What a server handler receives, validated (parseRequest). */
export interface RouteInput<K extends RouteKey> {
  params: Out<SchemaOf<K, 'params'>>;
  query: Out<SchemaOf<K, 'query'>>;
  body: Out<SchemaOf<K, 'body'>>;
}

/** What a handler returns for a JSON route; the server validates it with the response schema. */
export type RouteOutput<K extends RouteKey> = z.input<Routes[K]['response']>;

/** What the client resolves with. */
export type RouteResponse<K extends RouteKey> = z.output<Routes[K]['response']>;

/** Routes `call()` can fetch; `binary`/`text` routes are used through `url()`. */
export type JsonRouteKey = {
  [K in RouteKey]: Routes[K] extends { responseType: 'binary' | 'text' } ? never : K;
}[RouteKey];

type Arg<S, Name extends Part> = [S] extends [never]
  ? { [P in Name]?: never }
  : S extends z.ZodType
    ? object extends z.input<S>
      ? { [P in Name]?: z.input<S> }
      : { [P in Name]: z.input<S> }
    : never;

/** Arguments of `call(key, args)`: each part present exactly when the route has it, optional when empty. */
export type CallArgs<K extends RouteKey> = Arg<SchemaOf<K, 'params'>, 'params'> &
  Arg<SchemaOf<K, 'query'>, 'query'> &
  Arg<SchemaOf<K, 'body'>, 'body'> & { signal?: AbortSignal };

export type UrlArgs<K extends RouteKey> = Arg<SchemaOf<K, 'params'>, 'params'> &
  Arg<SchemaOf<K, 'query'>, 'query'>;

/** `[args?]` when every part is optional, else `[args]`. */
export type ArgsTuple<A> = object extends A ? [args?: A] : [args: A];
