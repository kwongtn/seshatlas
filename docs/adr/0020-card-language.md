# ADR-0020: Card language (names, meanings and bundle text follow the interface unless told otherwise)

Status: accepted, 2026-11-01. Owner decision 4 of 2026-11-01 (AGENT-RULES). Supersedes the default
"content locale chain `zh-CN, zh-TW, en`" of IMPLEMENTATION section 4 and SPEC section 17 question 3.

## Rule

One pure function in `packages/core/src/i18n`, `effectiveLocaleChain({ ui_locale, card_language, deck_locales })`,
returns the chain that resolves pack text (card names, orientation labels, suit names, meanings, spread
positions, prompt blocks, bundle text). Each locale appears once (compared case-insensitively), in this order:

1. the preferred language: the `card_language` setting when it is set (not `auto`), else `ui_locale`;
2. its bare language (`zh-CN` -> `zh`, `pt-BR` -> `pt`);
3. for Chinese only, the other regions of the same script, then the other script
   (`zh-CN`: `zh-SG`, `zh-Hans`, `zh-TW`, `zh-HK`, `zh-MO`, `zh-Hant`; `zh-TW` the other way round), because a
   reader of one script reads the other far better than English, and a deck that only has `zh-TW` should
   still serve a `zh-CN` reader in Chinese;
4. English;
5. `deck_locales[0]`, the first language the deck lists (`[]` for text that is not a deck's, such as spreads).

`resolveI18n` and `resolveMeaning` then fall back as before (the pack's default locale, then any). So an English
interface shows English names and meanings. A 简体中文 interface shows Chinese names where the deck has them and
meanings in English where it has none: the built-in RWS zh-CN meanings are empty on purpose, and the card page
says so. Search is unaffected: card-name matching covers every installed locale.

## Settings

- New `card_language: 'auto' | <BCP 47 tag>`, default `auto`; optional on write, so older clients, databases and
  mirrors (which lack it) read as `auto`. The mirror writes the settings document as stored, so new mirrors
  carry the field; importing an older mirror works.
- `locale_chain` stays in the document and in `GET/PUT /api/settings` (optional on write, default
  `zh-CN, zh-TW, en`) so nothing breaks, but nothing reads it any more. `SESHATLAS_LOCALE_CHAIN` still seeds it at
  setup and is otherwise ignored. A person who had customised it loses that customisation (the chain editor is
  gone from Settings); they can pick a card language instead. It can be removed in a later schema version.
- `DeckSummary` gains `locales` (additive) so the Settings select can offer every language an installed deck has.

## Where it is applied

Server: `localeChain(app, userId)` in `settings/store.ts` builds the chain; deck-bound views (`cardView`, deck
summary and detail, `packLabel`), `meaningFor` and the bundle assembly complete it with `withDeckLocale` (the
deck's first locale). Web: the card page and its personal overlay editor use `preferredLocale`; everything else
shows what the server resolved.

## Bundles

The renderer is unchanged: it resolves along the `locale_chain` it is given, and `fixtures/bundles/*/input.yaml`
carry their own chain, so no snapshot changes and `BUNDLE_RENDERER_VERSION` stays. Only what the server puts into
`locale_chain` changed: an English interface now yields an English bundle (before: Chinese names first by
default).

## Consequences

- Existing tests that assumed Chinese names in an English interface were updated deliberately (server catalog and
  reading tests, `e2e/tests/speed.spec.ts`).
- A reading list in English no longer shows Chinese position labels by default; `name_i18n` still carries every
  locale for type-ahead and search.
