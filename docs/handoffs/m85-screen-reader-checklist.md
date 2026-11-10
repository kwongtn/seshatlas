# M8.5 manual checklist: screen readers, a real phone, and other engines

For the owner. Written 2026-11-10 by the L8b sweep ([ADR-0100](../adr/0100-learn-a11y-sweep.md), [status](m85-l8b-status.md)). Everything the browser tests could check by attribute, by axe and by keyboard in Chromium is
already checked (`e2e/tests/m85-a11y.spec.ts`, `m85-motion.spec.ts`). **Nothing here has been done by a person or on a device**: no screen reader was run, no touch screen touched, no Firefox or WebKit opened. These steps are
for what only listening and touching can judge. Plan 12 asks for them to be recorded; the table at the end is for that.

Pairings to try (one pass each is enough, two labs per pass at least): **VoiceOver + Safari on macOS**, **VoiceOver + Safari on iOS**, **NVDA + Firefox** and **NVDA + Chrome** on Windows, **TalkBack + Chrome** on Android.
Use the sandbox person (fictional) for everything except the person-flow step, which needs one recorded person (make a fictional one; never real data). Run each step in English and once in 中文 (Settings > Language).

What "right" is, in short: a page has **one** title and you can get to it at once; a control tells you its name, its unit and its value in words; **one** short summary is spoken when a change settles and nothing while you are still
moving; the clock **never** speaks by itself; the tables say everything the picture draws; nothing says what a chart means; Chinese words are read by a Chinese voice.

## 1. The shell and the person flow (all four readers)

| # | Do | Should be heard | Note if |
|---|---|---|---|
| 1.1 | Open Learn from the navigation (phone: Settings > More > Learn). | The page title ("Learn", then "Seshatlas"), a heading level 1 "Learn". | The title is not spoken, or two level 1 headings exist. |
| 1.2 | List landmarks (VO rotor > Landmarks; NVDA `D`; TalkBack's Headings and Controls menu). | Main; a region "Learn"; navigation "Labs"; a region "Whose chart is shown". | A landmark without a name, or a name read twice. |
| 1.3 | From the top of the page press Tab once. | A link "Skip to the page heading" (visible only now). Enter: the focus is on the heading and its name is read ("Learn, heading level 1"; in a lab "Western lab"). | The link is skipped, or the focus lands somewhere that reads nothing. |
| 1.4 | Move through the "Labs" list. | Four links; the current one "current page". | The current lab is not marked in speech. |
| 1.5 | Reach the sentence under "Whose chart is shown". | "Showing the sandbox person (fictional)." as a status. | It is read as plain text with no role, or not found. |
| 1.6 | Activate "Use a person's chart". | A dialog opens, its title is read, the focus is in the "Person" box. Type a name: the options are announced as you move through them. Choose one: the dialog closes, **the focus is back on the button**, and the banner is spoken once: "Showing the birth data of NAME ... held in this tab's memory only ...". | The focus is lost; the banner is spoken twice or not at all; any birth date, time or place is spoken. |
| 1.7 | Switch on "Hide the name". | The banner now says "the loaded person"; the name is not spoken anywhere on the page. | The name is still read (the tab title, a label). |
| 1.8 | "Back to the sandbox person". | The sandbox sentence returns; the labs show the sample again. | The old person's chart is still read out. |
| 1.9 | Stop the server (or turn off Wi-Fi) and press a slider key in a lab. | The offline sentence is spoken as a status: "This section needs your server ...". The last chart is still readable. | Silence, or a repeated announcement. |

## 2. The Western lab (desktop width first)

| # | Do | Should be heard | Note if |
|---|---|---|---|
| 2.1 | Let the page sit for two minutes with the reader running. | **Nothing.** The scene clock ticks on the minute and is a `timer` that is not announced. Reach it by hand: "Scene time, timer, 2026-... Following the clock". | The reader speaks each minute. |
| 2.2 | Activate "Pause", then "Follow now". | The button's name changes between Pause and Follow now; the clock text says "Paused", then "Following the clock". | The change is not perceivable. |
| 2.3 | "Read the current state" (twice). | The summary is spoken each time, in one piece ("Ascendant 14 deg Cancer 3 min; ..."). | Spoken once only, or never. |
| 2.4 | Focus the time-of-day slider. | Its name with the unit and the range ("Time of day on the place's clock, in minutes, ..."), and the value in words (the time, the date and the zone). | Only a number is spoken. |
| 2.5 | Press Right Arrow once; PageUp; Home; End. | One step (4 minutes); the next larger unit; the start; the end. The value is re-read each time. | A jump of 10% (the browser's default). |
| 2.6 | Hold Right Arrow for two seconds. | **Nothing while held.** After you let go, **one** short summary ("Ascendant ...; Moon now in house 5; 2 aspects formed, 1 lost"), once. | Speech during the hold, or the summary twice. |
| 2.7 | Use the typed field and the minus and plus buttons of the same control. | Each is named ("Time of day ...: type a value", "Decrease ... by 4 minutes"). A value out of range says why. | An unlabelled field. |
| 2.8 | Move through the wheel: Tab to it, arrow keys over the bodies. | A figure with a caption; one tab stop; each body "Neptune, Aries 1.05°, house 2, ..."; "Skip to the table" is the first link. While a slider is held the picture is silent. | The picture chatters while you drag. |
| 2.9 | Read the Positions and Aspects tables. | Captions, column headers, one row per body; a changed cell says "(changed)"; the Moved column gives the arc in words; each aspect says tight, medium or wide, applying or separating. | A table read as one run of text. |
| 2.10 | Lat 67 (typed): the polar note. Switch the ghost off and on. | The note is a list item in "Notes on this chart"; the switch says on or off. | The polar fallback is silent. |
| 2.11 | With Beginner mode on, press an (i). | The popover opens; its title and the short text are spoken **while the focus stays on the (i)**. Esc closes it and the focus is still on the (i). Hovering or tabbing onto the (i) opens nothing. | The focus jumps into the popover, or it opens on hover. |
| 2.12 | **Phone width only** (or a narrow window). | A tab list "Chart or readout" with two tabs, the chosen one "selected". Left and Right move between them. "Skip to the table" selects Readout and the focus is on the tables. On TalkBack and iOS: swipe to the tab, double-tap. | The Readout tab content is read while hidden, or the skip link does nothing. |

## 3. The 紫微 stack and the 八字 stack

| # | Do | Should be heard | Note if |
|---|---|---|---|
| 3.1 | Reach the layer bar. | A radio group "Layer of the chart"; one stop; the chosen layer "checked". Right Arrow chooses the next layer **and** speaks it. | Two stops, or no state. |
| 3.2 | Choose a layer (any). | **One** summary after the change: 紫微: "流日 (by day): 庚辰; its 命宫 is the palace ...; 四化 stars: ..." 八字: "流日 (by day): 大运 ...; Flowing pillars: ...". | Nothing, or twice. |
| 3.3 | Chinese terms. | 大限, 流年, 紫微, 八字 and the star names are read with a Chinese voice, the English gloss with the English one. | The Chinese is spelled out letter by letter or read in the English voice. |
| 3.4 | The 四化 arrows (紫微). | The picture's arrows are silent (decorative). The layer table lists the four arrows, numbered 1 to 4, with their kind. | Arrows are spoken as unnamed graphics. |
| 3.5 | Step 流日 with the plus button, then play at 1x. | Each step: one summary. Play: the button says "Pause 流日 ..." while playing; a summary per step, never faster than the steps. | A flood of speech. |
| 3.6 | Turn on "Show 流分 and 流秒". Choose 流分. | The note "Not in common use: an extension by analogy ..." is read with the switch and on the layer. | The note is missed. |
| 3.7 | Follow the clock on 流时 across a 时辰 edge (20:59 to 21:01 is easy; set the device time near it, or wait). | **At most one** message a minute, only when the 时辰 changes. On 流分 or 流秒: none. | Speech every minute, or at every slice. |
| 3.8 | A birth without a 时辰 / a gender (the "Not known" choice). | A status sentence says what the chart needs and that nothing is guessed. | Silence. |

## 4. A real phone (iOS and Android, no reader first, then with one)

- Touch targets: the minus and plus buttons, the Play buttons, the tab strip, the layer bar, the speed choices (1x 2x 4x), the Pause button, the Reduce motion switch and the (i) are easy to hit with a thumb; nothing is hit by mistake next to them (the 4-minute minus and plus especially).
- The range thumbs: drag the time slider by touch. At 4-minute resolution the thumb should land where the finger is and the readout should keep up; the typed field and the plus and minus buttons should be easier than the drag. Note any jump, lag or dead zone.
- The system "Reduce Motion" (iOS) or "Remove animations" (Android) setting: open a lab; the "Reduce motion" switch should already be on; the arrows (紫微) should appear whole; no cell flashes.
- 390 px wide and 320 px wide: no sideways scrolling anywhere; the Western readout is the second tab; the sticky top bar never covers the control you tabbed or swiped to (use a Bluetooth keyboard if you have one).
- Larger text (iOS Larger Text, Android font size at its largest, or the browser's text zoom at 200%): nothing cut off, nothing on top of anything.
- Landscape; rotating while a slider is held; pinch zoom is allowed.
- The Pause button sits below the form in the 紫微 and 八字 labs (about 1,500 px down on a phone). Is that acceptable for a live scene that starts by itself? (An open question in the status file.)

## 5. WebKit and Firefox (not run by anyone yet)

- WebKit: `E2E_WEBKIT=1 corepack pnpm e2e --project=webkit tests/m85-a11y.spec.ts tests/m85-motion.spec.ts` (install it first with `corepack pnpm --filter @seshatlas/e2e exec playwright install webkit`). Safari 17 or later is needed for the `popover` attribute of the (i), `light-dark()` and `:has()`.
- Firefox (no project in the config): by hand, on Windows with High Contrast and on macOS with Increase Contrast: the pressed zoom button, the switches, the layer bar and the tab strip keep a visible edge; the native range input shows ticks; the `popover` (Firefox 125 or later); the service worker leaves the person's record out of the cache (Application > Cache Storage after loading a person: nothing from `/api/entities`).
- Both: `prefers-reduced-motion` and `forced-colors` emulate differently; set them in the operating system, not only in the developer tools.

## 6. Where to record the results

| Date | Reader + browser + device | Lab and step | Heard | Right? | Note |
|---|---|---|---|---|---|
| | | | | | |
