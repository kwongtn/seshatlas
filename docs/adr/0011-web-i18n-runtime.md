# ADR-0011: Web UI strings with typed catalogs and a small ICU interpreter, not paraglide-js

Status: accepted, 2026-11-01

SPEC §14.1 suggests paraglide-js or typesafe-i18n. The web app keeps its UI strings in TypeScript
catalogs (`apps/web/src/lib/i18n/{en,zh-CN}/<area>.ts`) and formats them with a ~150-line ICU
MessageFormat subset (`format.ts`: arguments, `number`, `plural` with `=n` and `#`, `select`, quoting).

- **Why not paraglide 2:** its inlang project loads its plugins from a CDN (jsDelivr) at build time,
  which breaks offline builds and adds a supply-chain dependency we cannot pin by lockfile; its
  locale strategies (URL, cookie, middleware) assume server rendering, while our UI locale comes from
  the user's settings after login in a static SPA.
- **Type safety without codegen:** `en` defines the keys; each `zh-CN` area file is
  `satisfies Catalog<typeof en>`, so a missing or extra key fails `typecheck`. A test checks every
  message parses in every locale and that zh-CN uses the same argument names as English.
- **Fallback:** `zh-TW`, `ms` and `ja` are prepared as empty catalogs; any missing key falls back to
  English. `UiLocale` in core still lists only `en` and `zh-CN` as selectable.
- **CSP-safe:** messages are interpreted, never compiled with `new Function`.
- **Content text** (card names, meanings, spread labels) is not in these catalogs: the server resolves
  it along the user's content locale chain (SPEC §14.5). Since ADR-0020 that chain is the card language, else the interface language, then English, then the deck's first locale.
