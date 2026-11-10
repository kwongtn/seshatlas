# ADR-0099: The learners' section shell: `/learn`, the lab switcher, "Use a person's chart" (M8.5 L8a)

Status: accepted, 2026-11-10. Slice L8a of the Learners' section ([plan](../ideas/m8-5-learners-section.md), sections 3, 4 (c), 7, 8, 10, 11 row L8, 12 "Privacy"). It links the three labs that
[ADR-0095](0095-western-lab.md), [ADR-0097](0097-ziwei-time-stack.md) and [ADR-0098](0098-bazi-time-stack.md) built on unlinked routes, on the controls kit of [ADR-0092](0092-learn-controls-kit.md) and the routes of
[ADR-0094](0094-learn-routes.md), and adds the labs' words to Beginner mode ([ADR-0078](0078-beginner-mode-switch-and-hint.md), [ADR-0080](0080-app-help-terms.md)). `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md`
and the plan were not touched. **No database change, no new dependency, no server change.** Status, wording flags and what was not verified: [m85-l8a-status](../handoffs/m85-l8a-status.md). Not done here, on purpose: lessons and
the sandbox pack file (L7), the accessibility sweep (L8b), `relations.yaml` and `slices.yaml` (L2b, L3b). Nothing here draws, shuffles, picks or interprets (P1, P2).

## What was built

| Part | Where | Notes |
|---|---|---|
| The shell on every learn page | `routes/learn/+layout.svelte`, `+layout.ts`, `lib/learn/shell/LearnShell.svelte` | The paragraph, the sandbox person named as fictional, a link to where recorded people live, the lab switcher, the person controls, the offline message. `loadArea('learn')` where the section mounts |
| The index | `routes/learn/+page.svelte` | `/learn`: three links with one sentence each. It mounts no lab, so it asks the server for nothing |
| The lab switcher | `lib/learn/shell/LabSwitcher.svelte` | Plain links in a `nav` named "Labs"; the current one has `aria-current` and a heavier edge, not colour alone |
| "Use a person's chart" | `lib/learn/shell/PersonControls.svelte`, `person.svelte.ts`, `person.ts` | One button (in the shell, in no lab), a picker in a dialog, a banner, "Hide the name", "Back to the sandbox person" |
| The labs take a birth | the three lab `lab.svelte.ts` and pages | An optional `birth` input; the route page hands it over; labs know nothing of the store |
| Navigation | `AppShell.svelte` ("Learn", zh-CN "学习"), Settings > More | There is no command palette in the app; see decision 9 |
| One sandbox file | `lib/learn/sandbox.ts` | The three per-lab sample files in one, marked as the placeholder for L7's sandbox pack file |
| Eight app terms | `help.app.learn-*` in the lazy `help` area | And their `<Hint>` placements in the shell and the labs |

## Decisions

### 1. One layout, and the page below it is built again when the person changes

`routes/learn/+layout.svelte` renders `LearnShell` and then `{#key learnPerson.generation}{@render children()}{/key}`. The labs read their inputs once, at open (ADR-0095 decision 1, ADR-0097 decision 1), so a new
person is a new lab: the key rebuilds the page, which reads `learnPerson.birth` once. The generation moves on a load and on a clear, not on the "hide the name" switch (that only changes words). The person lives
in a module store (`learnPerson`), so it survives a move from one lab to another (the switcher is a link inside the same layout) and is dropped by the layout's `onDestroy`, which runs when the section is left, and by
`pagehide`, so a page restored from the browser's back/forward cache never shows a person that was left behind. A lab with a person loaded ignores the address's fragment (the route passes none) and the sandbox
reading of the fragment is unchanged.

Heading structure: the shell has landmarks (a region named "Learn", the "Labs" navigation, the "Whose chart is shown" region) and no heading of its own, so each page keeps exactly one `h1` (the index's "Learn" or the
lab's title). The shell sits above that `h1`; it is compact on purpose (small type, one framed status line).

### 2. The words on top (plan 8, owner brief)

"A sandbox for moving values and watching a chart change. Nothing here is saved, and nothing leaves this device except the calculations that this app's own server does. It explains how a chart is worked out. It
never says what anything means." Then "The sandbox starts from a fictional person and an invented place, called Sampleton. Nobody real.", then a line that links People & things and Settings, where the people
recorded and their charts live. The catalog's P2 lint (ADR-0092 decision 9) refuses the second person in every `learn` string, so these strings say "this device" and "this app's own server", and the one string that
must say "needs your server" lives in the eager `shell` area as `offline.learn` (decision 5). The paragraph carries the (i) `app:learn-sandbox`.

"Sampleton" names two invented places: the Western lab's (49 N, 12 E, `Europe/Berlin`) and the stacks' (30 N, 120 E, `Asia/Shanghai`). The shell does not give coordinates, so it says nothing false; the status file
lists it as an open question (merge them, which would change the stacks' sample chart and goldens, or leave it).

### 3. "Use a person's chart"

**Reading.** `learnPerson.load(id)` makes one request: `GET /api/entities/:id?limit=1` through a second `createApiClient` whose `fetch` adds `cache: 'no-store'`. That is the existing endpoint with its
existing response schema; nothing on the server changed. The picker is the app's `EntityPicker` (`GET /api/entity-suggestions`), mounted only while its dialog is open, so a closed picker keeps no list of names
in the page. The response becomes a `LoadedBirth` in memory (`person.ts`): the date and time on the **birth clock** (`wallClock(datetime, tz)`, the way the person's own page reads it), `time` null for
`date_only` and `unknown`, the time kept and flagged for `approximate`, coordinates only when the record has both, a gender only when it is female or male, and a flag when it is "other". A record with no
birth, or a zone the browser does not know, loads nothing and says why in the dialog (`role="alert"`).

**The service worker finding.** Reading the service worker showed what the plan (section 8: "reads the stored birth through the existing entity endpoints into browser memory only") left out: the
service worker keeps a copy of **every authenticated GET `/api` answer** in Cache Storage (ADR-0012), so reading the person's record, which holds the birth, put it in Cache Storage. `e2e/tests/m85-privacy.spec.ts`
fails on exactly that when the request is made without `no-store` (checked by changing the one word and running it: the copy is `seshatlas-api-v1 .../api/entities/<id>?limit=1`). The fix is two lines of
principle and one of code: the shell's client marks its requests `cache: 'no-store'`, and `service-worker/index.ts` leaves a `no-store` request alone (`if (request.cache === 'no-store') return;`, before any
route test). No other request of the app uses `no-store` (grep), so nothing else changes. The picker's name search is the app's ordinary `GET /api/entity-suggestions`, which the worker keeps like everywhere else in
the app: a name and aliases, not birth data. The privacy test separates the two lists on purpose (`BIRTH` and `NAME`) and says so.

**What the labs get.** `toWesternBirth`, `toZiweiBirth`, `toBaziBirth` hand each lab the shape it already takes plus, for the Western lab, a `placeKnown` flag (planets only when there is a time and no place) and, for
the 紫微 stack, the clock time **as stored** beside the 时辰. The stacks send a 时辰 as the middle of its span (ADR-0097), which is right for a typed 时辰; for a stored birth at 23:30 it would put the birth on
the wrong day under `late_zi_next_day`, so a loaded time is sent as it is, and editing the 时辰 drops it (`setBirth`). The Western lab opens manual at the birth instant in the birth zone with the birth place; a date only
is read at noon with no place (the provider's own rule, plan 5.3); nothing is guessed. Plan 5.3's table is `planView`: a view that cannot be drawn says which fact is missing (`BIRTH_TIME_UNKNOWN` for 紫微, a missing
gender for both stacks), and the shell's banner lists, in words, what the record does not know. A gender of "other" is said and never mapped to female or male.

**The fragment.** `encodeScene(state, { personLoaded: true })` already dropped every control value and the zone. It did not drop a fixed instant, and the Western lab with a person loaded sits **at the birth
instant**, so `at=<ms>` would have written the birth moment into the address. `personLoaded` now also drops a fixed instant (a live flag stays: it names no instant). Each lab passes `personLoaded` when it was given a
birth, and ignores a fragment's birth controls in that case. Tests: the kit's fragment test, each lab's test (the written fragments are `#s=1&lab=...` and nothing else, however the birth is edited), and the e2e.

**Banner.** One sentence in a `role="status"` region that is always present: "Showing the sandbox person (fictional)." or "Showing the birth data of {name}, read from the records. It is held in this tab's memory only: not saved,
not in the address, and sent only to this app's own server to be calculated." A framed box with a heavier edge, and the sentence itself, so it is not colour alone. It stays for as long as the person does (an e2e
walks the three labs, a held slider, the hide switch, a phone width, and then the way back). **Hide the name** replaces the name in the banner, the live announcement and the tab title (`Page` gained an optional
`docTitle`) with "the loaded person"; the labs never print the name, and the e2e scans every text node and every attribute for it.

**Nothing is written.** The store makes one kind of request. `shell-guard.test.ts` reads the shell's sources: the only route it names is `GET /api/entities/:id`, no write verb, no `/api/learn`, no storage, no Cache
Storage, no address writes, no import from a lab. The e2e records every request of a full flow: the only non-GET requests are the two calculation routes, none matches LLM, export, bundle, composer, MCP, backup, and
the person's record is equal field for field before and after (its `updated_at` included) and its "what has left the system" is empty. The birth is in no URL and travels only in the POST bodies of
`/api/learn/*` (the e2e checks that it does travel there, so the check is not vacuous), and the server log holds paths only (the e2e reads it the way the L1 test does, for the birth and the name).

### 4. The labs' controls with a person, and nothing else changed

The Western lab's lat, lon and house-system controls are off when there is no place (the kit's reason, in words), the ramc readout needs a place, and the form of each stack says "Birth of the loaded person" with
one note that the record is not touched. The labs' sandbox notes become one sentence about the banner. The 紫微 and 八字 forms start their place boxes from the lab's birth, not the sample.

### 5. Offline (plan 10)

Each lab's network file reports to a tiny store (`lib/learn/link.svelte.ts`) after a request: an answer of any kind means the server is there, a failure before any answer means it is not. The shell shows
`offline.learn` ("This section needs your server: the charts are calculated there. The last chart stays readable.") in a status region while the last request got no answer, and the labs keep their last chart as they
did. No offline fallback ephemeris. The string is in the eager `shell` area because the P2 lint of the `learn` area refuses "your" (decision 2); one sentence in the first load is the cost. A closed section makes no
`/api/learn` request and fetches none of its words (`e2e`: ten ordinary routes, then the section; the build file that holds the learn catalog is requested by none of them).

### 6. Beginner mode (plan 4 (c))

Eight terms in the `help` area (en, zh-CN, generated zh-TW), as ADR-0080 prescribes (`app:<slug>`, `short` at most 200 characters, `body` at most 1200, none of the refused words): `learn-sandbox`, `learn-live`,
`learn-ghost`, `learn-settle` (interpolated and exact), `learn-what-if-offset`, `learn-ziwei-layers`, `learn-bazi-layers`, `learn-extension-layers` (流分 and 流秒, with the "not in common use" fact). The brief's
`learn:ghost` and `ziwei-layer:流月` are guide-pack ids (tier G); an app term is `app:<slug>`, and one term per stack's layer bar (not one per Chinese layer name) keeps the count down. The Chinese layer names are glossed word
for word and the texts say what a word is, never what a placement means. Placements: the shell's paragraph (all four routes), "Following the clock" after the live note, the ghost and the what-if switches, the tag
over the Western tables, the layer headings (`Titled`), and the 流分 and 流秒 toggle (the kit's `GranularitySelector` gained an optional `extensionHelp`). `Switch` and `Titled` gained an optional `subject` so the
footer says "not a reading of your chart". Counts per route: index 1, Western 5, 紫微 4, 八字 3 (budget 8 at 1280 px, 6 at 390 px; `m82-app-help` counts them with the rest of the app, `m85-shell` again). **Focus:**
`Hint` takes none: its button is a plain `popovertarget` button, nothing moves when the texts arrive or when it opens, and Esc leaves the focus on it; the e2e focuses a slider, waits for the (i) to arrive, holds a key,
opens and closes an (i) and goes back to the slider. With the mode off nothing is drawn, loaded or asked for (the sweep over the four routes and the person flow, in the style of m80 and m81).

### 7. One sandbox file (owner brief)

`apps/web/src/lib/learn/sandbox.ts` holds what `western/sandbox.ts`, `ziwei/sample.ts` and `bazi/sample.ts` held: the Western place and the control ranges, the 时辰 tables, one `SAMPLE_PERSON` (08:30 is in
the 辰 hour, index 4, so the stacks describe the same birth), the two birth types (`ZiweiBirth`, `BaziBirth`), `dateOk` and `timeOk`. Its header says it is the placeholder for the `sandbox` file of the `guide`
kind (L7), whose SPEC edit round is not authorised. Importers were updated; every existing test is unchanged and green.

### 8. The follow-ups the labs' agents queued

(b) is **done**: the Western lab's exact request now carries `tz` (the place's zone), and when the server's exact answer for the instant on screen gives another UTC offset than the browser's `Intl` does, one line in the
notes says so with both numbers (`zoneClash`; not compared for a what-if offset or another zone). It adds no request (the exact request exists already) and changes no stored bytes. (a) the readout as a second tab at
390 px is **skipped** and (c) the pack's aspects, orbs and names in the window response is **skipped**; the reasons are in the status file.

### 9. Navigation

"Learn" (zh-CN 学习, zh-TW generated) is a sidebar item with the `dial` icon, after Decks & spreads; on a phone the tab bar keeps its five places and Settings > More gains a **Learn** button, where People, Statistics
and Decks & spreads already are. The app has no command palette and its search is of readings, so there is no palette or search entry to add. If one is built, the entry is `/learn`.

## Consequences and limits

- A person loaded in one lab is rebuilt in the next: the labs start fresh (live, default layer) with the same birth. Edits made to the birth in one lab do not follow the person to another.
- The banner and the intro sit above the lab's `h1`. A screen-reader user meets them first; whether the order is right is for L8b and for a person who uses one.
- The tab title shows the person's name unless hidden: a browser history or a bookmark made while a person is loaded keeps that title on the device (the address itself has no birth or name). This is the owner's own
  device (ADR-0050, ADR-0056); the switch is there for a shared screen.
- The stored record's other fields (stories, readings) are returned by `GET /api/entities/:id` with `limit=1` and dropped by the shell; they are in memory for a moment and in no store.
- `GET /api/entities/:id` computes the person's derived charts on the server (the existing behaviour of the person's page). Opening a person here costs about what opening their page costs.

## Alternatives not taken

- **A `POST` that returns the birth.** No such existing endpoint, and a new one would be a server change for something the `no-store` GET already does; the brief says to use the existing endpoints.
- **Reading through the shared `call` and removing the copy afterwards.** The copy is made by the service worker after the answer, in another context; deleting it is a race. Not asking for a copy is simple.
- **A new page for the person flow, or the button in each lab.** The brief asks for one button in the shell; the shell owns it and the labs only take a birth.
- **Putting the person in the labs' own state and swapping it in place.** The labs own live clocks, windows, abort controllers and settle timers; a rebuild is the only change that cannot leave a stale one.
- **Dropping only the controls from the fragment and keeping `at`.** The Western lab sits at the birth instant; found by asking what the scene's time is for that lab.
