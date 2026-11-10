# ADR-0100: The accessibility, motion and performance sweep of the Learn section (M8.5 L8b)

Status: accepted, 2026-11-11. Slice L8b of the Learners' section ([plan](../ideas/m8-5-learners-section.md), sections 7, 11 row L8, 12), after the shell ([ADR-0099](0099-learn-section-shell.md)), the labs
([ADR-0095](0095-western-lab.md), [ADR-0097](0097-ziwei-time-stack.md), [ADR-0098](0098-bazi-time-stack.md)) and the kit ([ADR-0092](0092-learn-controls-kit.md)). It repeats for the new section the sweep that
[ADR-0087](0087-m8-reflow-and-accessibility-fixes.md) and [ADR-0088](0088-post-sweep-web-ui-round.md) made for Beginner mode, and the M7 chart reviews. `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md` and the plan were not
touched. **No new feature, no new dependency, no database or server or core change.** Findings, numbers and what was not verified: [m85-l8b-status](../handoffs/m85-l8b-status.md). The manual part (screen readers, a
real phone, Firefox and WebKit) is [m85-screen-reader-checklist](../handoffs/m85-screen-reader-checklist.md): nothing in it has been done.

## What the sweep does

**`e2e/tests/m85-a11y.spec.ts`**, against the real server, WCAG 2.2 AA (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`), any impact, no rule switched off.

1. *The matrix.* Twelve modes (en light and dark at 1280; zh-CN light, zh-TW dark at 1280; en at 640 px, which is a 200% page zoom of 1280, and at 320 px; zh-CN dark and zh-TW light at 390 px; forced colours in en light 390 and
   zh-CN dark 1280; 200% text in en at 390 and zh-CN at 1280) by every state of the section: the index; the Western lab at rest, on the readout tab of a phone, after a stop (ghost, Moved column, changed cells),
   with a control held (the bare picture), polar, only the date known, ghost off, a what-if UTC offset, a typed refusal (`DATE_OUT_OF_RANGE`), live and after three ticks; the 紫微 stack live, on each of its six layers,
   on both sub-layers with the extension note, live on 流时 after a 时辰 edge, with no 时辰; the 八字 stack on its six layers, after an edge, with no birth time and with no gender. At 200% text each state also
   asserts that nothing is clipped or on top of anything. In a window under 1024 px a state also asserts that the page does not scroll sideways, and axe leaves out of that scan a control that the app's own fixed bar
   covers at that scroll position (ADR-0087 finding 8; the keyboard test below judges that it scrolls clear).
2. *What axe cannot judge.* Heading order and one h1 per page, named landmarks, one main, and the skip link past the shell; focus never under the sticky bar (2.4.11: 70 Tab and 70 Shift+Tab presses per page at 320
   and 390 px); target sizes (2.5.8: 24 px for every control, 44 px for the kit's); a typed twin and two step buttons for every slider and no draggable element (2.5.7); text spacing (1.4.12: line height 1.5,
   letter spacing 0.12em, word spacing 0.16em, paragraphs 2em, by a constructed style sheet, which the page's CSP allows); the (i) toggletip (1.4.13: hover and focus open nothing, a press opens, the pointer may rest on
   the content, Esc closes and the focus stays) and the chart's mark tooltip (Esc); the name, role and value of every slider (a native range with a name, a bound and a value in words), of the phone tabs (one tab stop,
   `aria-selected`, `aria-controls` and `aria-labelledby` both ways, Left, Right, Home, End, the skip link opens the readout), of the layer bars (a named radio group, one stop, one checked) and of the one polite
   atomic live region and the silent named timer; Chinese text in an English page marked as Chinese (3.1.2); the marked-cell reflow; and the forced-colours contrast of text on a filled accent in both themes.
3. *States that need a person, Beginner mode or no server.* The person flow (picker open, a match, a person loaded in each lab, the name hidden) in three modes; Beginner mode on with every visible (i) of each page
   opened in turn and axe run with it open, in two modes; the offline message and the last chart in two modes.

**`e2e/tests/m85-motion.spec.ts`** (plan 12): nothing plays by itself, with and without the system setting; the system setting of reduce (the lab's switch starts on, every element in `main` has a transition and
animation of no length, a stop is not eased, the changed cells are marked without a flash and stay, the four 四化 arrows are whole at once, numbered 1 to 4 and labelled, a step leaves nothing running, a live tick is
applied at once); the lab's own switch in both directions (on with no system setting is the same; off against a system setting of reduce lets the arrows draw on, one after the other, and stand whole); flash safety
(a changed cell fades over at least 400 ms in one iteration; a burst of stops starts at most two highlights in any second); Pause on screen while a live scene runs, in each lab at 1280, 390 and 320 px; the live region
(nothing while a key is held, ONE message after it is released and never repeated, nothing for ten minutes of Western ticks, one message per 时辰 edge and at least a minute apart for both stacks, nothing for thirty
minutes of 流分 or two of 流秒, one message for a stepped unit, "Read the current state" speaks every time it is pressed).

**What was added to the existing specs.** A starting instant for the clock (decision 4); two tests that waited for the network's quiet now wait for their request (`m85-privacy`), and one that pressed a key on a frozen clock now lets the clock run for 500 ms (`m85-timestack-bazi`, a flake of the test, not of the lab); the four `color-contrast` exemptions in forced colours removed (the Western lab, the two stacks, the Backgrounds spec; decision 3); the filter of the 1 px skip links widened from
`a.skip-link` to `a.skip` (the shell's link is hidden the same way); the Western phone tests read the readout through its tab. No assertion was weakened.

## Findings and fixes

Severity: blocker = a person cannot use it; serious = a WCAG 2.2 AA failure or a wrong announcement; minor = polish, a question, or an exemption the spec records.

| # | Severity | Where | Cause | Fix |
|---|---|---|---|---|
| 1 | serious | Every `SceneFigure` zoom button (the pressed `1×` is `primary`) and the sidebar's "New reading": axe `color-contrast` in forced colours | Chromium paints the system colours but reports the author's `-webkit-text-fill-color` (the pale `--c-on-accent`) to axe, which reads that: 1.06 to 1.12 on the system canvas, light and dark. `currentcolor` does not help (the reported value is resolved before the override) | `tokens.css`: `--c-on-accent: ButtonText` under `forced-colors: active`. A system colour is not overridden, so the reported colour is the painted one. One rule fixes every use (Button, IconButton, Step, the app shell, the home page). Test: the fill equals the colour, and axe's contrast rule, in both themes; it fails without the rule (checked) |
| 2 | serious | Western lab, a stop, in a window narrower than the table (390 px with the readout tab chosen, 320, and 640 px): the page scrolled sideways (603 px wide in a 390 px window) | The hidden "(changed)" word of a marked cell is `position: absolute` and its containing block was the page, not the scrolling table, so a cell far to the right widened the document. Under reduced motion the marks stay, so it lasted; otherwise 900 ms (the same cause as ADR-0087 finding 2) | `.cell.changed { position: relative }`. First written for every cell; an A/B of the held-key frame test showed no cost either way, but only a marked cell holds the word, so only it is positioned. Test: marks held by reduced motion at 640, 390 and 320 px; fails without the rule (checked: 603 px at 390) |
| 3 | serious | Western, 紫微 and 八字 "Notes": axe `list` | `<li role="status">` is no longer a list item, so the `ul` held a child that is not one | The `li` is plain and the status role is on a `span` inside it (same words, same live region, same test ids) |
| 4 | plan | Western lab at 390 px | The plan asks for the readout as the second tab; L5 stacked it and L8a skipped it | See decision 2 |
| 5 | minor | The play-speed choices of both stacks (1x 2x 4x), 32 px tall | `Segmented size="sm"`. 24 px is the AA floor (it passed), the kit's rule is 44 | `Segmented` gained `size="lg"` (the 44 px `--tap`); the two stacks use it. Test: the kit's controls are 44 px on every lab |
| 6 | minor | Every learn page | The shell (three landmarks, a paragraph, the person button) sits above the h1; a keyboard or screen-reader user meets it on each page | See decision 1 |
| 7 | serious (a test) | `m85-timestack-bazi` "nothing is stored" | The test presses Increase 流时 on a live scene; between 23:00 and 24:00 in Kuala Lumpur that is the last 时辰 of the day and the button is disabled | See decision 4 |
| 8 | minor, left | The chart's mark tooltip (every `SceneFigure`, M7) | `.tip` is `pointer-events: none` and `aria-hidden`: it goes with Esc and with the focus, but a pointer cannot rest on it (1.4.13 "hoverable"). It repeats the mark's accessible name and holds no control | Left. Shared M7 component, not the section's; the label is the mark's own name. Listed in the status file |
| 9 | minor, a question | The 紫微 and 八字 labs: where Pause is | The live clock follows from the moment the page opens; the clock block, with Pause, sits after the birth form: 987 and 1,104 px down at 1280 px, 1,561 and 1,609 px at 390 px | Left, and asked of the owner (decision 7). The Western lab's Pause is 730 px down at 1280 px (on screen) and 1,028 px at 390 px |

## Decisions

### 1. One h1, a shell of named landmarks above it, and a skip link past the shell

Each page has exactly one `h1`: the index's "Learn" or the lab's title (`Page`). The shell has no heading. It is a region named "Learn" (the paragraph), a navigation named "Labs", and a region named
"Whose chart is shown" (the banner, the button, the way back). The headings under the h1 do not skip a level (h1, h2 sections, h3 "Notes on this chart").

The h1 could be first by putting the shell inside `Page`, after its header (a context snippet from the layout). Not taken: the layout builds the page again when the person changes (ADR-0099 decision 1), and the shell
would then be rebuilt with it, losing the focus that the picker's dialog hands back to its button and re-creating the banner (a status region that must exist before it changes). Keeping the shell in the layout,
above the page, costs one thing: every page begins with it. The cost is paid by **a first Tab stop, "Skip to the page heading"**, which is out of sight until it has the focus and then puts the focus on the h1 itself
(so a screen reader says the title). `learn.shell.skip`, en and zh-CN; zh-TW generated. A test walks all four pages: one h1, no skipped level, one main, every region and navigation named, the skip link is the first
stop, and the focus is on the h1 after it and out of the shell on the next Tab.

### 2. The Western readout is the second tab below 40rem

Below 40rem a tab list "Chart or readout" (`ViewTabs.svelte`: ARIA tabs, a roving tabindex, Left and Right and Home and End select and move the focus, one tab stop) shows "Chart and controls" or "Readout". Both panels stay
in the page: the figure's description and its "Skip to the table" link point into the readout, and the live state of the lab does not care which is shown. The one not chosen is `hidden`. The tab list sits under the
clock block, so Pause, Follow now, Freeze and Read the current state are above the tabs and reachable from both. From 40rem the list is not drawn and the panels carry no role and no `hidden` (`display: contents`
puts their sections in the grid exactly where they were): the desktop is unchanged, which the whole existing suite and the perf test confirm. `MediaQuery` of `svelte/reactivity` tells the page which it is; it does not
remount anything when a window crosses 40rem. The figure's own skip link runs `getElementById(tableId).focus()`; a capture listener on the chart's panel selects the readout tab and calls `flushSync()` first, so the
tables are shown when the figure's handler looks for them. The existing phone assertions (the 200% text test, axe at 390) now read both tabs.

### 3. Forced colours at the source

See finding 1. Not taken: an `-webkit-text-fill-color` rule on every component with a filled accent (five components, and the next one would be missed); a filter in each spec (what L5 to L8a did, five copies);
`forced-color-adjust: none` on the buttons (it would paint the author's colours in a mode whose point is to refuse them).

### 4. No learn spec depends on the hour

A live scene opens at "now", and what is on screen follows from it. `e2e/harness/m85-clock.ts` starts every learn spec's page clock at one instant, 2026-11-10 12:15 UTC (20:15 in Kuala Lumpur, a 戌 hour, far from every
edge of a minute, a 时辰, a day and a month), and lets it keep pace with real time from there (`page.clock.install`); a test that steps a clock by hand installs its own after and wins (a second install replaces the
first; checked). A frame-budget test measures the page's own frames, which an emulated clock replaces, so it gets the fixed `Date` only (`setFixedTime`). The grep for other real-clock readers found none: the
fixed instants in the specs are written out, and no spec compares with "today". The bazi test passes at 23:25 in Kuala Lumpur, where it failed.

### 5. Exemptions the specs record

Four, each with its reason in the code: (a) the 1 px skip links are left out of the 200% "clips its content" test, as the figure's always was (they are hidden on purpose until focused); (b) in the focus test a mark
whose hit rectangle is covered by another mark's hit rectangle is not "obscured" (two bodies close together; the focus ring is drawn by the mark; this is the figure's M7.1b case, and chrome covering a control is still
reported); (c) 3.1.2 asks for a language mark on a passage, not on a technical term or a name: 紫微, 八字 and the layer names in an English sentence are terms, and the test asks for the mark on six Han characters or
more; (d) at a phone width axe's `target-size` is run without the controls that the app's own fixed bar covers at that scroll position (ADR-0087 finding 8).

### 6. Performance is measured, not argued

The held-key frame test of the Western wheel (4x CPU, 120 frames), the date hold and the discrete-step bursts of both stacks were run again after the fixes, alone, one worker. The stacks' bursts pass with room (p50 16 to 17 ms,
max 22 to 32 ms, nothing over 50 ms, three runs each). The wheel had no margin in L5 and has none: on the machine as it was (other sessions running, load 3 to 7) it makes a median of 43.5 to 47.6 fps with the ghost drawn while
held (bar 50), and **the code before this slice made the same 47.6 fps median in a back-to-back run of five**; L8a recorded 59.9 on a quieter day. The first form of the marked-cell fix (every cell positioned) looked 2 ms slower in
the same A/B, so only the marked cells are positioned. No bar was changed; the status file has the numbers and the open question.

### 7. Pause: what "always on screen" is taken to mean

WCAG 2.2.2 asks for a mechanism to pause auto-updating information. The labs have one: a text button "Pause" (which becomes "Follow now"), in the clock block, visible and reachable in every state of a live scene
(including the Western readout tab: the clock block is above the tabs), at 1280, 390 and 320 px, and nothing covers it. That is what the test asserts. It is not in the first window of the 紫微 and 八字 labs (the
birth form is above it). A sticky bar for it would be a new control, and on a 320 px window it would take much of the height; moving the clock block above the birth form would change the Tab order of two labs.
Neither is done; the owner is asked (status file, open question 1).

## Consequences and limits

- Chromium only. No screen reader was run, no touch device used, no Firefox or WebKit opened: the checklist lists what only a person can judge.
- The matrix is slow (the two new specs take about 6 minutes together). It is the cost of "every state in every mode"; the individual groups can be run with `-g`.
- The Western lab's Pause button is 730 px down at 1280 px: on screen at 900 px high, off screen on a phone.
- A test is only as good as its states: the 3.1.2 and target-size checks look at the states they open; a state added later is covered by the matrix only if it is added to it.

## Alternatives not taken

- **The h1 first, by moving the shell into the page.** Decision 1.
- **A sticky Pause, or the clock block first.** Decision 7.
- **Remounting the Western lab as two components at 40rem.** The sections keep their place and `hidden` does the rest; the wheel, its marks and the hosts of the frame loop are not rebuilt by a rotation.
- **Fixing the changed-cell reflow by removing the hidden word.** It is what a reader of the table hears ("changed"); the box is the fix.
- **Axe in each existing spec at more modes.** One spec owns the matrix, so a mode is added once.
