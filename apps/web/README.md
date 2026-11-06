# @seshatlas/web

The Seshatlas PWA: SvelteKit 3 (adapter-static, single-page app), Svelte 5 runes, TypeScript strict.
It talks to `apps/server` only through the typed client from `@seshatlas/core`. Decisions:
ADR-0010 (styling), ADR-0011 (i18n), ADR-0012 (SPA, auth gate, CSP, offline), ADR-0019 (M3: mentions,
birth data, consent gate, statistics), ADR-0027 (M4: consent screen, connected apps, pending queue,
audit log), ADR-0032 (M4.1: the MCP switch, permissions, permission requests, accept confirm). Status:
`docs/handoffs/web-m3-status.md`, `web-m4-status.md`, `web-m41-status.md`.

## Run

```sh
corepack pnpm --filter @seshatlas/server dev   # API on :8731
corepack pnpm --filter @seshatlas/web dev      # http://localhost:5173 (proxies /api to :8731)
corepack pnpm --filter @seshatlas/web build    # apps/web/build + size report
corepack pnpm exec vitest run --project web    # component and unit tests (jsdom)
corepack pnpm --filter @seshatlas/web typecheck
CONTRAST_REPORT=1 corepack pnpm --filter @seshatlas/web contrast   # print every contrast ratio
```

`SESHATLAS_API_URL` points the dev proxy elsewhere. The `/design` route (development only) shows every
component in both themes and locales.

## Structure

```text
src/
  app.html                 shell HTML (no inline script; static/theme.js applies the theme pre-paint)
  hooks.client.ts          runs first: Zod without JIT (no `new Function` probe under the CSP)
  routes/                  one folder per screen; +layout.svelte is the auth gate and app shell
  service-worker/          offline cache (ADR-0012)
  lib/
    api/client.svelte.ts   call(), apiUrl(), session (state + CSRF), logIn/logOut
    api/resource.svelte.ts resource(): data/error/loading/retry for a screen
    i18n/                  t(), formatWhen(), catalogs per area: en/<area>.ts + zh-CN/<area>.ts
    styles/                tokens.css (design tokens), base.css (globals), tokens.test.ts (contrast)
    components/            design-system components (no domain knowledge)
    reading/               CardFace, SpreadLayout, OrientationDial, CardChooser, the wizard (draft.ts holds
                           its rules as pure functions), reading rows, meaning panel
    browse/                timeline filters, calendar heatmap, provenance chips, personal overlay editor
    llm/                   Markdown renderer (no {@html}), export, paste-back, interpretations, predictions,
                           consent.ts (why a bundle was refused, why the redaction profile is what it is)
    mentions/              `@` mention text area (MentionText), mention chips, EntityPicker, entity names by id
    context/               "Calendar and sky": SkyPanel (农历, 干支, 节气, moon), SkyLine preview, MoonGlyph
    entities/              people and things: form, alias input, birth data (solar/农历), page sections,
                           stories, consent, links, purge
    stats/                 statistics dashboard: sections, bar/column charts with table alternatives, filters
    settings/              settings sections, pack import report, trash and purge
    mcp/                   M4: Consent, AppsScreen (+ AppCard, edit and token dialogs), PendingQueue/PendingItem,
                           AuditLog; text.ts (untrusted text, redirect check), apps.svelte.ts (app names by id).
                           M4.1: McpSwitch (the master switch), PermissionRequests + PermissionDialog (Pending's second
                           tab), PermissionsOverview + NeverList (Settings → Permissions; the joke list is UI only),
                           ScopePicker (risk, groups, fold), words.ts (tool names as sentences). Scope ids, risk and the
                           default set come from the server, never from a list here.
                           Loaded lazily with their routes (`loadArea('mcp')`).
    design/Gallery.svelte  the /design gallery (development builds only)
    shell/                 setup, login, navigation
    settings.svelte.ts     the user's settings, loaded once after login
    toast.svelte.ts        toasts.show(), toastUndo()
  test/                    fake-api.ts (in-memory server over the real route table), fixtures.ts, axe.ts
```

## Conventions

- **Data:** `const r = resource((signal) => call('GET /api/readings/:id', { params: { id }, signal }))`
  in the component; render `r.loading` (Skeleton), `r.error` (ErrorState with `onretry={r.retry}`),
  empty (EmptyState saying what to do next) and data. Never parse responses yourself: `call()` already
  validated them against the route's schema. Errors are `AppError`; show `errorMessage(e)` and map
  `fieldErrors(e)` (pointers like `placements/2/card_ref`) to fields.
- **Links:** `resolve('/readings/[id]', { id })` from `$app/paths`; a wrong route fails typecheck.
- **Strings:** every visible string goes through `t('area.key', params)`. Add the key to
  `i18n/en/<area>.ts` and the translation to `i18n/zh-CN/<area>.ts` (typecheck fails if one is
  missing). ICU syntax: `{name}`, `{n, plural, one {# card} other {# cards}}`, `{x, select, a {..} other {..}}`.
  Dates of readings: `formatWhen(ts, reading.tz)`, never the browser's zone.
- **Styling:** scoped `<style>` reading tokens (`var(--c-ink)`, `var(--sp-4)`, ...). Form controls use
  the global `.control` class. No inline `style="..."` attributes (CSP); use `style:prop={value}`.
  Touch targets at least 44px (`var(--tap)`). Respect `prefers-reduced-motion` (tokens do for durations).
- **Accessibility:** every control has a label (Field, or `aria-label` on IconButton); one `h1` per
  page (`Page`); dialogs are `Dialog` (native `<dialog>`, focus returns to the opener); live updates
  use a polite live region. Component tests run `axeViolations()`.
- **P1/P2/P10:** nothing picks, suggests, randomises or pre-fills a card or orientation. Anything a
  model wrote is labelled (`llm.badge`) with its status; ratings and outcomes say "your own judgement".
  No exported symbol is named draw/shuffle/pick/random (`pnpm guard`).
- **Markdown** from people or models: render with the Markdown component (no `{@html}`).
- **Storage:** localStorage only through `storage.ts` (guarded); drafts under `draft:` are deleted on logout.
- **Keyboard:** global `/` (search), `n` (new reading), `?` (help) in the root layout; in the wizard
  Enter places the highlighted card, Shift+Enter reversed, `r` flips and arrows turn the card in focus,
  Ctrl/Cmd+Enter saves from any field. Single-key shortcuts never fire while typing (`keys.ts`).
- **Mentions:** text fields that can name people use `MentionText` (same props as `TextArea`, plus
  `bind:mentions` where the record has a list). It never acts on keys while an input method composes.
- **Calendar and sky:** context payloads come from the server (`GET /api/context`, stored snapshots);
  import provider types only, never `lunarFacts`/`moonFacts`, so the calendar libraries stay out of the
  bundle (the dev-only `/design` gallery is the exception).
- **Drafts:** the wizard writes its draft as you type and when it unmounts, so an expired session loses
  nothing; an explicit logout removes drafts after the screens unmount.

## Tests and checks

- `src/**/*.test.ts` (Vitest, jsdom, @testing-library/svelte). `src/test/fake-api.ts` stubs `fetch` with
  an in-memory server over the real route table: requests are validated with `parseRequest`, so a test
  fails if the UI sends what the server would reject. Fixtures are built from the committed packs.
- `axeViolations()` runs WCAG 2.x A/AA rules (contrast is covered by `tokens.test.ts`, as jsdom has no layout).
- The wizard test scripts a 7-card horseshoe by keyboard; the chooser test checks the 60-second path stays fast.
- Bundle: `build` prints the JS/CSS size and what the first load of `/` fetches.

## How to add

- **A screen:** `src/routes/<path>/+page.svelte`, wrap it in `<Page title=...>`, load with `resource()`,
  add a nav entry in `lib/shell/AppShell.svelte` if it is top level.
- **A string:** the key in `i18n/en/<area>.ts`, the translation in `i18n/zh-CN/<area>.ts`.
- **A component:** `lib/components/X.svelte` (generic) or `lib/reading/X.svelte` (domain); a test
  beside it (`X.svelte.test.ts` if it uses runes), including `axeViolations()`; an entry on `/design`.
