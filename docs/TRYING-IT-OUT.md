# Trying Seshatlas yourself (M0–M6)

Everything below runs on your Mac. Nothing leaves it. Data lives in `./.data` (git-ignored); delete that
folder to start again.

## 1. Start it

Needs Node 22 or newer (you have 24). Dependencies are already installed; if not, run
`corepack pnpm install` first.

**Quickest, with hot reload (two processes started for you):**

```sh
cd ~/seshatlas
SESHATLAS_DEV_PASSPHRASE='pick a long passphrase here' corepack pnpm dev
```

Open <http://localhost:5173>. The passphrase must be at least 12 characters. If you leave the variable
out, the first screen asks you to choose one (on localhost no setup code is needed). The API listens on
port 8731, not 8787, because 8787 is used by `caveman-proxy` on this Mac.

**Closest to a real self-hosted install (one process serving the built app):**

```sh
corepack pnpm --filter @seshatlas/web build
SESHATLAS_ENV=development SESHATLAS_PORT=8731 SESHATLAS_DATA_DIR=$PWD/.data \
SESHATLAS_WEB_DIR=$PWD/apps/web/build SESHATLAS_DEV_PASSPHRASE='pick a long passphrase here' \
corepack pnpm --filter @seshatlas/server start
```

Open <http://localhost:8731>. Only this mode exercises the strict security headers, the service worker
(offline reading) and "install as app".

## 2. A tour worth doing

1. **Log in**, then open **About** and read the disclaimer.
2. **Library:** open the Rider–Waite–Smith deck and a spread. The horseshoe and the 6-card cross are plain built-in
   spreads like the rest: you confirmed their position meanings (2026-11-05), so no "unconfirmed" note.
3. **Daily entry:** from Home, start the daily card. The app never suggests a card: you name the card you
   drew by typing (`star`, `3c`, `qs`, `18`, or a Chinese name such as `愚者`) and press Enter.
4. **New reading, horseshoe:** question, cards by keyboard (Enter assigns and moves to the next
   position, `r` flips, arrows rotate), add a **jumper**, add a **photo**, save. Time yourself with a
   7-card reading; the automated test does it in about 24 s.
5. **Reading page:** meanings with provenance chips, "Calendar and sky" (农历, 干支, moon), edit a core
   field with a reason and watch a **revision** appear; delete it and press **Undo**.
6. **Export:** open Export on a reading, choose a variant and redaction, **Copy**. Paste it into any LLM.
   Check that it starts with the reading title and contains the instruction that the draw is authoritative.
7. **Paste-back:** paste the LLM's answer under the reading (or this sample, which has a card that was not
   in your draw so you can see the warning, and one prediction):

   ````text
   ## Overview
   A short test reply.

   ```json
   { "seshatlas_trailer": 1, "summary": "A steady pace beats a rush.", "themes": ["patience"],
     "card_notes": [], "advice": ["Take the next step in small pieces."],
     "predictions": [ { "text": "A decision becomes clearer.",
       "horizon": { "kind": "relative", "relative": "2-3 weeks" },
       "confidence": 0.5, "check_in_after_days": 21 } ],
     "questions_for_querent": [], "cards_referenced": ["The Tower"], "flags": [] }
   ```
   ````

   Then: **Open loops** shows the check-in; record a **follow-up** and your own rating.
8. **Search:** try English and Chinese words, filters, and a question containing `<b>x</b>` (it must show
   as plain text).
9. **People and things:** create "Alex Tan" with aliases, a 农历 birth date (tick 闰月 to see the
   conversion), then write a reading with `@Al…` in the question. Mark another person as a **client**:
   an export must be refused until you record consent, and then it pseudonymizes. Consent has no section of its
   own: one card above the stories shows the status ("No consent recorded", "Agreed to LLM export", ...) and
   how the person appears in exports now, with **Change** and **History** on the right. **Change**
   (records what they said, with a date and note; Esc or Cancel closes it and focus returns to the button) opens
   inside the card, and so does **History** (the earlier records, read only). The entity page lists "what has left the system". Try the zip
   export (it is the subject-access file; to move an entry to another instance use "Move one entry to another instance or account" below)
   and the typed-confirmation purge.
   Purge asks what replaces the person in readings where they were the querent or reader (a placeholder or
   "anonymous"), shows how many readings and revisions change, and can also rewrite `@Name` text. For someone
   who is not a client, **Change** also picks how they appear in exports (real name, pseudonym or removed; Settings
   sets the default for new people).
10. **Statistics:** needs a handful of readings; recurring-card flags are labelled as a heuristic and
    show counts.
11. **Settings:** change language to 简体中文, theme, passphrase; copy the calendar (ICS) feed link;
    import a pack zip (try `fixtures/packs/valid/`, zip one of the folders).
12. **Language and small helpers:** card names and meanings follow the interface language (English shows
    English names; 简体中文 shows Chinese names, with English meanings because the built-in Chinese ones are
    empty); Settings has a separate **Card language**. **New reading** opens with the spread of your previous
    reading (change it freely; no card is ever filled in). In **People**, typing "Alex Tan" offers the chips
    "Alex" and "AT" to click. Under **Notes, photos and time**, **Add location** (off by default) takes a place
    name and coordinates, or your browser's position only when you press the button; nothing is looked up online.

13. **Backups and where you are logged in:** in **Settings**, "Backups" has **Back up now** (an archive appears
    in the list and in `.data/backups`, readable only by you) and shows the last nightly backup and mirror export;
    "Nightly backup and mirror" sets the time (default 03:30 in your time zone), a switch and how many archives
    to keep. "Where you are logged in" lists each browser or device with a coarse network (never the full
    address): log in from a second browser, then log it out from the first, or use **Log out everywhere else**.

14. **Prompt composer:** on a reading's **Export** page, "Compose the prompt" shows the blocks you can use on the left and
    the template's own list on the right. Add a block, move it up or down with the buttons (dragging works too), switch
    the order from "By category" to "Manual", and watch the preview and the token line change. **New block** writes one
    of your own (try `{{querent.name}}` and `{{tone}}`: an unknown name is flagged, and you can give it a value).
    **Save as template**, edit, then **Save as new version**; Copy records `template_id@version`. Built-in blocks and
    templates never change: duplicate one to edit a copy. A Lenormand, runes, playing-card or I Ching reading starts
    from its own standard template.

15. **Lenormand 3x3 box:** New reading, choose **Method: Lenormand**, spread "Lenormand 3x3 box". Type each card by number,
    name or its playing-card corner (`12`, `birds`, `9h`) and press Enter. Open the optional **Significator** step to name
    the card for the querent (nothing is suggested). On the Grand Tableau (9x4) the cells are houses ("House 12, Birds").
    The reading page lists the derived facts (neighbours, knights, houses) under "Method facts".

16. **A rune pull and playing cards:** choose **Runes**, a three-card spread; type `fehu`, `ᚠ` or `f`. Shift+Enter lays a
    rune reversed (Merkstave); symmetric runes such as Gebo say why they cannot flip. **Playing cards** take `7h`, `qs`,
    `10c`, `joker`; neither deck has pictures, so the faces are text (number or glyph, name, suit in words).

17. **An I Ching cast:** choose **I Ching**, pick how you cast, then set the six lines from the bottom with the buttons or
    the keys 6, 7, 8, 9. Nothing is pre-selected and Save stays off until all six are set. The figure, the hexagram, the
    nuclear hexagram and (with changing lines) the relating hexagram appear as you go. The saved reading shows them too, the
    classical 卦辞 and the 爻辞 of the changing lines (labelled as public-domain text from the pack). Search finds the reading
    by the number or name of any of the three. Or type the cast in the box above the lines (six values `789867`, two trigrams
    and a moving line `3 5 2`, or a hexagram and its changing lines `11 25`; the (i) beside the label explains them) and
    press Enter. **Settings, I Ching** (ADR-0161): number the hexagrams King Wen, Fu Xi or Mawangdui, choose which of the
    three comes first and whether they sit stacked or side by side, mark a changing line with the traditional ring and cross,
    a dot or a cross, read 6 to 9 the other way round (or as yin and yang only), and start from the top line. A saved cast
    always holds the usual 6 to 9.

18. **Library:** the **Methods** tab lists the I Ching and opens a table of the 64 hexagrams (search by number, pinyin or name);
    the Decks tab now shows Petit Lenormand, Playing cards and Elder Futhark.

19. **繁體中文:** Settings, Profile: choose **繁體中文**. The interface, the dates and the 农历 labels switch to Traditional
    characters (農曆, 閏月), and the deck names too (韋特塔羅). The I Ching's classical text is shown as the pack has it. All of
    it is machine converted from the zh-CN text and not yet read by a native reader (ADR-0044, `docs/WORDING-REVIEW.md`).

20. **Several I Ching packs:** Settings, Packs: **Method packs** lists the built-in I Ching. Import a second method pack
    (`method.yaml` with `adapter: iching`, under its own id such as `kwongtn/iching-wilhelm`; the test fixture is
    `fixtures/packs/valid/iching-alt`, zip its files) and it appears beside the built-in without replacing anything. Press
    **Use this one**: new casts show that pack's names. Readings you saved earlier keep the pack they were saved with
    (a muted "Names from ..." line says which); if a reading's pack is not installed on this machine it is shown with the
    pack in use and a note "Recorded with X, showing Y". Nothing switches by itself. The same goes for decks: two Lenormand
    decks can sit side by side and the new-reading page offers both.

21. **Your own wording and notes:** open a card (Library, a deck, a card), expand **Edit wording, add a note or flag for review**,
    pick **简体中文** as the language, type your own name for the card and press Save. The card page, the library, new readings
    and the bundle preview now use your name in that language (English stays the pack's); the pack itself is not changed. Add a
    note and set **Needs review**: a "Needs review" badge appears, and **Library, Items I flagged for review** lists it (filter by
    pack and language, **Mark approved** when done). Your notes and review notes never go into a bundle or to a connected app.
    **Remove** shows an Undo. Spreads, positions, hexagrams and decks take the same panel.

22. **A 紫微斗数 chart:** make a person (People and things, New) with a birth date, an exact or approximate **birth time** and a
    gender. On the person's page, below the calendar and moon, **Birth charts** opens on 紫微斗数 (or on the chart you looked at last on this device): 命主, 身主, 五行局, the twelve
    palaces as a table (宫位, 干支, 主星, 辅星, 杂曜, 四化, 亮度, then the 大限 age range, the 长生十二神 stage and the three 神煞 of each palace, which every cell of the picture also draws; 来因宫 is named in the palace column) and a small table of 大限 / 小限 / 流年 / 流月 / 流日. Choose **Picture
    and table** for the classic 4x4 chart drawn above the table (the page remembers the choice). Nothing in it is chosen for you:
    Tab once to enter it, the arrow keys move between palaces (命宫 first; Home returns to it), Enter, Space or a click **pins** a
    palace and lights its 三方四正 while the rest dim, Esc or a click on the middle clears. Hover or focus shows the palace's row as a
    tip. Above it, **Period shown** (本命 / 大限 / 小限 / 流年 / 流月 / 流日 / 流时, read at the as-of date) changes the palace names and
    the four 四化; **Star names** sets them horizontally or vertically; **Show the 神煞 rows** adds the three 神煞 rows; the
    **Layers** box under the picture shows the **飞化 lines** of the pinned palace (off until you tick it); **1x / 2x** zooms
    (the picture scrolls inside its own box, and the "Skip to the table" link jumps to the table). The picture adds no
    word of reading, only the line "A calculation, not an interpretation." Every block ends with "Computed by ziwei v1. This is
    a calculation, not an interpretation." The app writes no reading of the chart. At 390 px the palaces are blocks; the picture is
    still offered and scrolls sideways at a readable size. Leave the birth time out (or choose "date only") and the tab says what
    to add, with a link to the field; no chart is guessed.

23. **A 八字 chart:** the **八字** tab shows two pictures above the tables. The **pillars picture** draws the four pillars (十神
    above each stem, the 藏干 under each branch, the 日主 pillar framed apart and named), the ten 大运 with the current one marked
    by a word and a heavier frame, and the five element counts as bars, each element also written as its character. The
    **天体图** (sky at birth) puts the Sun, the Moon and the five planets on a ring of the 12 month branches and the 24 节气, south
    up. Below them the tables are unchanged: the 日主, the 流年, the pillars, the counts and the 大运 sequence. Gender is needed;
    for "other" see item 27. Try the keyboard: Tab enters a picture at one stop; Left and Right walk the pillars (or the 大运
    strip, or the bodies in order of longitude), Down and Up move between the pillars and the strip, Home and End jump to the
    ends; Enter or Space pins what you are on (a pillar lights its stem, branch and 藏干; a 大运 lights the day pillar it is
    measured from; a body lights its month branch and 节气) and dims the rest; Esc or a click on the background clears it.
    **Order of the pillars** switches between 年月日时 and 时日月年 and is remembered on this device. At 390 px each picture
    scrolls sideways inside its own box at a readable size, and "2×" zooms; "Skip to the table" jumps to the tables. Without a
    western chart for the person the sky picture is replaced by one line saying why. Neither picture reads anything into the chart.

24. **Western natal:** the **Western natal** tab lists the ten planets (sign, degrees, retrograde or direct), the aspects and
    the planets on the chosen date against the natal chart. It says plainly that houses and lunar nodes are not calculated.
    Open a reading from a day when the server lists `western-astrology` in `SESHATLAS_PROVIDERS`: its "Calendar and sky"
    gains the same planet table for the reading's time.

25. **Change the date:** under **Read as of** pick another date (1900 to 2100) or press **Today**; the periods, the 流年 and the
    transits are read at noon of that date and the heading says so. A date outside the range is refused at the field.

26. **Copy as Markdown:** press **Copy as Markdown** on a chart; a dialog says the text holds birth data, that it leaves the app
    through your clipboard and that Seshatlas keeps no record of this copy. Choose the language of the text first if you like
    (the chart language by default, or 简体中文, 繁體中文 or English). For a client without consent, or a person set to appear as a pseudonym
    while "Keep full birth dates and times" is off, the button is replaced by the reason and a link.

27. **Chart settings:** Settings, **Charts**: the school of star placement, 闰月 handling, 真太阳时, where the year turns, when the
    nominal age goes up, which chart to calculate when the gender is "other" (also used by 八字), the language of the charts and
    the five aspect orbs. Defaults are marked and each option has one sentence. Save, return to the person: the charts are
    recalculated and show the options they used. An orb of 31 is refused at the field.

27a. **Read the charts in another language than the interface (ADR-0058):** on a person's page, **Birth charts** has a
    **Chart language** control: Same as interface, English, 简体中文, 繁體中文. With the interface in English choose 简体中文: the
    紫微 names, the western planets, signs and aspects, the 八字 terms and the table headings and notes of the chart turn
    Chinese, while the title, tabs, date and copy buttons stay English. One tap saves it (Settings, Charts, **Language of the
    charts** shows the same choice; reload the page to see it kept). Try English with a Chinese interface too: 紫微 says its
    English names are a free translation, and 八字 stays Chinese with English glosses on the ten gods and elements. **Copy as
    Markdown** follows the chart language unless you pick a language for the copy; the chart variables in prompts follow it
    as well.

28. **Chart variables in the composer:** on a reading with a person as querent, open Export and, in the prompt composer, add the
    block "Include the 紫微斗数 chart data of the querent". **Variables** lists `ziwei.natal`, `ziwei.decadal` and the others with
    a one-line description and "(needs the querent's birth data)". With a profile that hides birth data (pseudonymize or strip,
    unless "Keep full birth dates and times" is on) or a querent without a birth time, the preview shows each one as left out
    and says why in plain words.

29. **Licence and source code:** open **About**: it states the licence (AGPL-3.0-or-later: "either version 3 of the License, or (at your option) any later version") and links the full text (`/LICENSE`). Under
    **Source code** it shows the link set in `SESHATLAS_SOURCE_URL`; with the variable unset it says that the person running this
    server has not published one and owes it to the people who use the server. Start with `SESHATLAS_SOURCE_URL=http://x` and the
    server refuses to boot (https only).

30. **Choose a house system and see the houses (W7):** give a person a birth date, an exact birth time and a birth place with
    coordinates, then open Settings, **Charts**, **Western chart**. The first block says which ephemeris runs ("Swiss Ephemeris
    2.10.03, data files in use, houses available", or the plain reason it is not, and what to do), which data files are loaded and
    the years they cover (the standard files for 1800 to 2399 ship with the server: nothing to download), and, under "Get more
    years and asteroid files from the Swiss Ephemeris site" (a link to the official download page), where to put more of them (the
    `ephemeris/` folder in the data folder, then a restart; yours are read first). Pick **Whole Sign** (each choice has one sentence; the
    default is marked), Save, and open the person's **Western natal** tab: the **Houses** table, the **Angles** (Ascendant,
    Midheaven, Descendant, IC, Vertex), each planet with its house, and an "Options used" line in the same words as the
    settings. Choose the sidereal zodiac with an ayanamsa, or the mean node, and watch "Options used" change. Without a
    birth place the planets are still shown and the page says exactly what is missing, with a link to the birth place field.
    Chiron and the asteroids can be ticked out of the box; for a birth before 1800 or after 2399 the chart says they are outside the
    years the data files cover (ADR-0057).

31. **The chart wheel:** on the same tab a drawn wheel (houses from the cusps, the sign ring, planets with a retrograde mark,
    aspect lines that differ by colour and by dash) sits above the tables, with the **aspect grid** (a triangle of body against body,
    a symbol and the orb in each cell) under it. The signs, planets and marks are the project's own drawn symbols (shapes, not font
    characters), so they look the same on every device. It is always there; without a birth place it shows the planets only. It is a
    second view of the same numbers, and the tables are the full record ("Skip to the table" jumps to them). **Try it:** Tab enters the
    picture at one stop; Left and Right walk the bodies in order of longitude, Home and End jump to the ends, Down and Up move between
    the bodies, the aspect lines, the grid, the signs and the houses; Enter or Space pins what you are on (a body lights its aspect
    lines, its partners, its sign and its house; an aspect line or grid cell lights both bodies and says "Sun trine Moon, orb 1.23
    degrees"; a sign or house lights the bodies in it) and dims the rest; Esc or a click on the background clears it. Nothing is
    pinned until you pin it. Under the wheel a row of **chips** (a symbol and a name per body) does the same with a tap, the
    precise way on a phone; for the keyboard the row is one Tab stop and Left, Right, Home and End move along it. **Layers** (signs, houses and numbers, angles, major aspects, minor aspects, degrees, retrograde marks,
    aspect grid, and the transit ring with its date when there is transit data) are checkboxes, remembered on this device; the minor
    aspects, the degrees and the transit ring start off. Under the tables a small **Elements and modalities** table counts the bodies
    (fire, earth, air, water; cardinal, fixed, mutable) as numbers with a bar: counts only, no reading. Switch **Show written
    details** off with the keyboard to keep the wheel with symbols only and hide the tables from sight (screen readers still get
    them); the choice is remembered in the browser. Try it at 390 px (the wheel scales and "2×" zooms), in dark mode and in
    Windows high-contrast or print preview.

31a. **The chart at a glance and the print view (M7.4, ADR-0072):** open a person with a birth date, time and gender. Between About and the
    exports card, **The chart at a glance** shows a small drawing of the chart you looked at last in Birth charts (the first time: Western,
    else 紫微, else 八字), three or four plain facts (the Sun, Moon and Ascendant signs; 命宫, 五行局 and 命主; 日主 and the four pillars) and
    the line "This is a calculation, not an interpretation." The drawing is made from the live calculation only once the card scrolls into
    view, nothing is stored, and the chart you pick is remembered on this device. **Open charts** jumps to Birth charts on that chart. Try a
    person with no birth data (the card says what to add and links to the birth fields), an unknown time (it says Seshatlas never guesses
    one), an approximate time (a note says the hours may be wrong), no gender (the Western chart is still drawn), a pet, and a person in the
    trash (the explanation only). In Birth charts every chart has a **Print view** link: a plain page with the name, the chart, the date it
    is read at, the drawing in black on white and every table. **Print or save as PDF** opens the browser's own dialog (the browser makes
    the file); **Back to the person** returns. It is your own screen, not an export, so it is not recorded under "What has left the
    system", and the printout holds the name, birth data and place: keep it private. Try the print preview (A4), dark mode (the page stays
    white) and 390 px (the picture scrolls inside its own region).

31b. **Save a chart as a picture, as an SVG or a PNG (M7.5b and M7.6b, ADR-0073, ADR-0074):** in Birth charts press **Save as a picture** on a chart (it is
    not offered for a person in the trash). A dialog opens with the picture as the file would be, made by the server from the same calculation; change the
    **header** (Minimal; With label, which is the person's pseudonym, never the real name; Full, which also writes the birth date, time and place), the **colours**
    (Light, Dark, Print) and, on 八字, which picture. The layers, detail, 紫微 period and the other display choices are taken from the chart on the page as it is now
    (switch a layer off on the page, open the dialog again, and the picture follows). Under **File type** choose **SVG** or **PNG**:
    - **SVG** (the default) is a vector file, sharp at any size. Its text is **drawn as shapes** by default, so it looks the same on every computer, with no font needed;
      the letters cannot be selected or searched. Choose **Editable text** if you want to edit or search the words: they are real text, which another program may show in a
      different font.
    - **PNG** is a picture of pixels, for slides and chats. Pick a **size** (Small 1200, Medium 2400, Large 4096 pixels on the long side) and a **background** (Paper colour or
      Transparent). A PNG always has its text drawn as shapes and carries no hidden data (no EXIF, XMP, colour profile or text notes). The preview is the PNG itself.
    The dialog remembers your last file type, text, size and background on this device (not the header or colours). Under "What this file shows" it says in plain words what
    the file reveals; one line above the buttons says it too. **Download SVG** or **Download PNG** saves the file (its name has the chart, the date and six characters, never a
    name, and ends in .svg or .png) and the dialog closes with focus back on the button. Only then is the export recorded: on the person's page, **What has left the system
    about this entry** lists "Saved as an SVG file" or "Saved as a PNG picture" with the chart, colours, header and date it was read at, and nothing else. Looking at the preview
    records nothing. Try the refusal for a character that cannot be drawn as shapes: give a person a birth place with a rare Chinese character (for example 龘村), set Settings,
    **Redaction when text leaves Seshatlas**, **Export to a file** to None, and choose the **Full** header: the preview is replaced by a plain reason (the label or the birth
    place line has a character that cannot be drawn) and two buttons, **Use the short header** and, for an SVG, **Use editable text**. Each changes one choice and shows a new
    preview; nothing is changed for you and nothing is saved. Try: Settings, **Redaction when text leaves Seshatlas**, **Export to a file** set to Pseudonyms, with **Keep full birth dates and times** on and **Keep place names** off: the **Full**
    header is greyed out with the reason and two links, and the Western wheel is drawn with the planets only, which the dialog and the picture
    both say; turn **Keep place names** on and the Ascendant and Midheaven come back, with a line that they show the birth place to about a
    kilometre. A person whose birth time is only **approximate** gets one more line under the header of every picture ("Birth time approximate: the double hour and
    what depends on it may be wrong."), whatever header you chose, because the file leaves without the page's note. A client who has not allowed exports (no consent recorded) gets the reason and a link to the consent form, and no picture. Open
    the saved SVG in a browser or a vector editor: it holds drawn shapes only (or text, if you chose editable text), no script, links, name or hidden data; open the
    PNG in any picture viewer. At 390 px the controls stack, the preview sits under them and a refusal scrolls into view; on a wide screen the preview stays beside the controls
    as you scroll.

31c. **Pick how the chart pictures look (M7.7, ADR-0075):** in Settings, **Charts**, scroll to **Appearance** (also in the contents list at the top). Each of the three
    families (Western chart, 紫微斗数, 八字) has its own **Style** list: **Parchment** is the look the app has always had; **Print (black and white)** uses greys only and tells the
    six kinds of aspect apart by dashes and widths; **High contrast** has darker inks on white and brighter ones on black. Choosing one saves at once (a toast says which) and the
    **Preview** under it redraws a made-up sample chart, never anyone's birth data, in light and dark. Open a person's Charts: that family's pictures now use the style, and so do
    the aspect legend under the wheel and the person-page card. Choose a style, press **Save as a picture** and download an SVG: the colours are the style's own (open the file: print is all
    greys) and a small line under the picture says `style chart-style-print@1.0.0`; the same tag is in the export record under "What has left the system". To add one, import
    `fixtures/packs/valid/chart-style-example` (zip the folder, Settings, **Packs**, import): it appears in every family's list and under Settings, Packs, Method packs, **Appearance**, where
    it has no "Use this one" because the choice is per family. If a chosen style ever goes missing the page says it is not installed any more and draws the default. Changing a style never recalculates a chart or changes a saved reading; the authors' guide is `docs/CHART-STYLE-PACKS.md`.

31d. **Mesoamerican calendars (MM.3a, SPEC 12.9):** the system is **off** until you switch it on: Settings, **Charts**, the switch for the Mesoamerican calendars (it is
    the setting `charts.mesoamerican.enabled`; while it is off nothing is calculated, shown, bundled, exported or returned over MCP). Then open a person who has a birth **date**
    (no time, gender or place is needed or read): **Birth charts** has a Mesoamerican tab. It shows, as plain facts for one calendar day (midnight to midnight, in the birth's time
    zone): the **Long Count**, the **Tzolk'in** day (number and sign), the **Haab** day (counted from 0) and period, the **Calendar Round**, the **thirteen-day group** (named by its number
    and the sign it begins with), the **Lord of the Night** (G1 to G9, no name), the **year bearer** and the **Aztec day**, ending with "Computed by mesoamerican v1. This is a
    calculation, not an interpretation." Nothing says what a day means, and a line says that the 260-day count is still kept today by K'iche' daykeepers in highland Guatemala.
    Try a person born on 2012-12-21: under the default 584283 the Long Count is 13.0.0.0.0 and the Calendar Round is 4 Ajaw 3 K'ank'in (Smithsonian NMAI). In Settings, Charts, the
    options are the correlation (584283 default, 584285, 584286), the Aztec alignment (`caso` default, `caso-1519`, `follows-tzolkin`), the school and whether the K'iche' name is shown
    beside the Maya name; change one and the tab recalculates and names what it used. A birth date before 1582-10-15 or after 2400-12-31 is refused with a plain reason; a person
    with no birth date is told a birth date is needed. The tab is birth data: with a redaction profile of `strip` (or `pseudonymize` without "Keep full birth dates and times") it
    is left out of copies, bundles and MCP, as for the other charts. The names come from the built-in pack `mesoamerican-default` (Settings, **Packs**, **Method packs**; each table
    and row cites its source). The labels on the screen are the web part's; check them against this description.

    **Day-sign pictures (glyph sets; design note `docs/GLYPH-SETS.md`):** the Tzolk'in day signs show a small picture beside the name. The default is the built-in set `mesoamerican-daysign`
    (twenty public-domain drawings by Ekwoman from Wikimedia Commons; it ships in the web build and its licence and credit are shown under the table). It is chosen in Settings, **Charts**, the
    Mesoamerican options (the setting `charts.mesoamerican.glyph_set`: absent is the built-in set, `none` shows no pictures, anything else is the id of a set of your own). This is a display choice:
    it never changes the calculation or what a copy, bundle or MCP answer holds. **To use your own set**, make a folder `<data dir>/glyph-sets/<set-id>/` (the data directory is `SESHATLAS_DATA_DIR`:
    `.data` in development, `/data` in the Docker image) holding a `set.yaml` and the pictures it names. The `set.yaml` has: `id` (the folder name; `^[a-z][a-z0-9-]{0,39}$`, and not `none`),
    `name`, `adapter: mesoamerican`, `kind: tzolkin-day-signs`, `licence` (free text, required), optional `attribution` and `source` (an `https://` address), `monochrome` (`true` if the art is one
    ink colour, so the dark theme may invert it) and `glyphs:`, which maps **exactly** the twenty glyph keys of the pack (`tzolkin-imix`, `tzolkin-ik`, `tzolkin-akbal` ... `tzolkin-ajaw`; the same
    keys as `glyph` in `packages/packs/methods/mesoamerican-default/day-signs.yaml`) to file names. A file is an `.svg`, `.png` or `.webp` of at most 256 KiB, named `^[a-z0-9][a-z0-9._-]{0,63}$`
    (no subfolder, no link). The easiest start is to copy `apps/web/static/glyphs/mesoamerican-daysign/` and replace the drawings. A set that fails any check (a missing or extra key, a file that is
    not really the picture its name says, an SVG with a script, an event handler, an outside link or a DOCTYPE) is left out of the list, and nothing about it is logged. You are responsible for the
    right to use and store the pictures you add (`docs/LICENSING.md`).

31e. **Hebrew date (MM.3b, SPEC 12.10):** the system is **off** until you switch it on: Settings, **Charts**, the switch for the Hebrew date (the setting `charts.hebrew.enabled`;
    while it is off nothing is calculated, shown, bundled, exported or returned over MCP). Then open a person who has a birth **date**: **Birth charts** has a Hebrew tab. It shows,
    as plain facts, the **Hebrew date** (year, month name, day, and whether the year is a leap year; a leap year has Adar I and Adar II and no Adar), the **Omer** day (1 to 49, or
    "no count" outside 16 Nisan to 5 Sivan) with that day's pairing of two sefirot as a name and no gloss, and, only if you chose a dating, one of the **72 names**, ending with "Computed
    by hebrew v1. This is a calculation, not an interpretation." Nothing says what a date, a count or a name means. Try a person born on 2026-11-18: the default reads 8 Kislev 5787
    (a leap year); 2026-04-03 is 16 Nisan 5786 (Omer day 1) and 2026-05-21 is 5 Sivan 5786 (Omer day 49); 2024-02-29 is 20 Adar I 5784 and 2024-03-11 is 1 Adar II 5784. In Settings,
    Charts, the options are **day begins** (midnight, the default, or sunset), **angel dating** (none, the default, or the 72 quinaries) and the school (`default`, or `quinaries`, which
    only presets the angel dating and says it is the pack's own reading); change one and the tab recalculates and names what it used. With **midnight** the date is that of the civil day
    of the birth and no time or place is read. With **sunset** the date advances at sunset at the birth place, so it needs a birth time (an approximate time is computed and flagged)
    and a birth place with its coordinates; without them the tab says which is missing. Try Jerusalem, 2026-11-18: at 16:00 local time it is 8 Kislev and at 17:00 it is 9 Kislev (the
    sunset is about 16:38; this fixture is computed, not published). A place with no sunset that day or the day before (the midnight sun, for example Tromso at 69.65 degrees north on 2026-06-21) gets a
    plain "no sunset" reason, never the midnight date. With **quinaries** the name follows the Sun's position at the birth instant, so it needs a time of birth: a date-only birth on
    a day that holds a boundary between two quinaries says a time is needed, never a guess. A birth date before 1582-10-15 or after 9999-12-31 is refused with a plain reason; sunset
    and the angel dating are supported for the years 1000 to 3000 only. The tab is birth data: with a redaction profile of `strip` (or `pseudonymize` without "Keep full birth dates and
    times") it is left out of copies, bundles and MCP, as for the other charts; with **sunset** the date and the Omer day also need the birth place to be allowed to leave
    ("Keep place names" on, or no redaction), and when it is not they are left out and the chart says so, never replaced by the midnight date. The names come from the built-in pack
    `hebrew-default` (Settings, **Packs**, **Method packs**; each table cites its source). The labels on the screen are the web part's; check them against this description.

31f. **Western extra blocks: lots, aspect patterns, declination parallels (MM.4b, SPEC 12.4):** they are **off** until you switch them on: Settings, **Charts**, **Western chart**, the three
    block switches (lots, patterns, parallels), and two choices for the lots: the **lot set** (`reversed`, the default, or `ptolemy-lilly`) and the **sect rule** (`sun-house`, the default,
    or `sun-horizon`). With all three off the **Western natal** tab and its copied Markdown are exactly what they were. Switch one on and the tab gains a section for it, and "Options used"
    names it. **Lots:** the Lot of Fortune and the Lot of Spirit (the `ptolemy-lilly` set holds the Fortune only, with the same arcs by day and by night), each with its longitude, sign and
    house. Lots use the Ascendant, so they need a birth time and a birth place: without a place the section says a place is
    needed, and with the place not allowed to leave (redaction profile) the chart is sent without the lots and says so. Try Greenwich (51.4779 N, 0.0015 W), Placidus, tropical, 2000-01-01
    12:00 UT: Fortune 327.22 degrees (Aquarius 27.22) and Spirit 81.31 (Gemini 21.31); at 00:00 UT the same day (night) the default gives Fortune 249.59 (Sagittarius 9.59), `ptolemy-lilly`
    gives 124.46 (Leo 4.46), and Spirit 124.46.
    These are computed values, not published ones; only William Lilly's worked Fortune of 1647 is published (a test). **Patterns:** each pattern found (grand trine, T-square, grand cross,
    yod, kite, mystic rectangle, and a stellium of three or more bodies in one sign) with its member bodies and the aspects that form it, found within the orbs of the orb preset you chose;
    a grand cross hides its four T-squares and a kite its grand trine. The yod needs the quincunx, a minor aspect: with minor aspects off the section says the yod was not searched. No
    place is read. **Parallels:** the declination of the ten planets, each pair in parallel (the same side of the equator) or contraparallel (opposite sides) within 1 degree, and the
    bodies out of bounds (a declination beyond the mean obliquity of date; the Sun is left out of that test). No place is read. Try 2026-11-24 12:00 UT: Mars and Jupiter are in
    parallel, the Sun and Uranus in contraparallel, and the Moon and Pluto are out of bounds (computed on the Swiss files). Nothing says what a lot, a pattern or a parallel means. The names
    and the numbers come from the built-in pack `western-astrology` (Settings, **Packs**, **Method packs**; each table cites its source, and the pattern definitions and the 1-degree orb say
    they rest on secondary sources). The labels on the screen are the web part's; check them against this description.

32. **Swap a chart-data pack:** Settings, **Packs**, **Method packs** now also groups the 紫微斗数, 八字 and western
    astrology packs, each with its schools or orb presets. Import `fixtures/packs/valid/ziwei-alt` (zip it first, like any pack),
    press **Use this one**, then in Settings, **Charts** choose one of its schools and Save. The person's 紫微 tab names the
    school and `pack@version` under "Options used" and lists the stars the pack moved. An option you set yourself in Charts wins
    over the school; leave it on "Not set" to let the school decide. Packs list their languages by name ("English"), not by code.

33. **Credits:** About now has "Works by others" with the Swiss Ephemeris credit (Astrodienst AG, AGPL-3.0) and a link.

34. **How it was made:** About has a block "A note on how this was made": Seshatlas is "vibe-coded" (built with heavy AI
    assistance, to the best of its creator's knowledge), there may be mistakes or discrepancies in the code, the card, chart and
    calendar data and the translations, check what matters against a source you trust, and issues and pull requests are
    welcome on the GitHub page. For now the last line is plain text, "GitHub page: address to be added" (no link). The owner makes
    it a link by setting `PROJECT_REPO_URL` (an https address) in `apps/web/src/lib/about/project.ts`. Look at it at 390 px and in
    the other two languages.

35. **Beginner mode (M8.0):** off unless you ask. On a fresh install, the last step of setup asks "Are you new to divination or to this
    app?" with two equal buttons; an install that already exists is never asked. Switch it any time in Settings, **Help and learning**, or
    with the light-bulb button in the header (it announces "Beginner mode on" or "off"). While it is on, Settings shows two small (i)
    buttons, **Bundle** and **Redaction**: click, tap or press Enter or Space on one and a small box explains the word (hover and focus do not
    open it; Esc, a click outside or its own Close button closes it; only one is open at a time). **More** opens a longer text. Try it at
    390 px (the box is pinned to the bottom edge), in dark mode, and in 简体中文 and 繁體中文. Switch the mode off and no (i) is drawn anywhere and the
    texts are not even downloaded (browser dev tools, Network). The boxes say what a word in the app means, never what a card means; only five app
    terms exist so far (bundle, redaction, scope, pending, export record) and only these two are placed on a screen; the rest of M8 follows.
36. **Guides and the Glossary (M8.1b):** to try swapping a guide, install the fixture one (the built-in glossaries are item 37): zip the folder `fixtures/packs/valid/guide-terms`
    (`cd fixtures/packs/valid/guide-terms && zip -r ../../../../tarot-guide.zip .`, files at the archive root) and import it in Settings, **Packs**
    ("Check and install"). A second guide for the same tradition is the same folder with another `id` in `guide.yaml` and in the `guide:` line of each
    `terms/*.yaml` (and different wording). With Beginner mode **on**, the **Guides** section lists each guide with its version, "N reviewed / M draft" and
    "Explains this tradition" (it has no (i) of its own). Press **Use this guide** on the other one: the toast says so. Open the deck page of Rider-Waite-Smith
    (Decks & spreads) and press the (i) beside **Major arcana**: its box says "From the guide: Tarot terms. Explains a term, not a reading of your cards." and
    has a **Glossary** link to the entry; choose the other guide and its words change. **Use the built-in guide** clears the choice. With the mode **off** that section waits ("Nothing is loaded here until you ask", **Show guides**), and the network tab shows no
    `/api/guides` request on any ordinary page. The Glossary (Library, **Glossary**; or `/library/glossary`) always works: terms grouped by tradition, a
    filter box, a link like `#tarot:arcana` that scrolls to and focuses the entry, and 繁體中文 shows the Simplified terms converted. Open it once online,
    go offline in the browser, reload: it still opens. A draft term carries "Draft, not yet reviewed".
37. **Tradition hints on the screens (M8.3b):** with Beginner mode on, the built-in glossaries (tarot, Lenormand, runes, playing cards, I Ching, spreads) put an (i)
    beside a word where you meet it. Try: **New reading**, step **Spread** (the (i) beside the field name) and step **Extra cards** (one beside **Add a clarifier**
    and one beside **Add a significator**); choose the method **I Ching** and enter six lines (the preview has an (i) on **Changing lines**, **Primary hexagram**
    and **Relating hexagram**). **Decks & spreads**: the Rider-Waite-Smith deck (the (i) on **Major arcana** and on the first suit), the runes deck (**aett**, **merkstave**),
    a card page (**Keywords**, and the orientation heading of a tarot card), a spread page (its name and the **Position** column; the **Celtic Cross** page explains the
    Celtic Cross), and **Methods**, **I Ching**, **Browse the 64 hexagrams**. On a reading: the I Ching cast, a Lenormand reading's **House** column, a runes reading's
    **Aett** column and a playing-card reading's **Suit** column. Each box says "From the guide: ..." with the guide's own name, and links to the Glossary. A word the
    screen does not show gets no (i): the wizard says "Who is it for", so "querent" has none there. In the wizard, choose the spread **Three cards**: a closed
    **About this spread** shows the spread pack's description "From the pack: Three cards", and the method **Runes** shows **About this deck** with the pack's note
    about the nine runes that cannot be reversed. The pack's words are shown as written; with the mode off neither the (i) nor these notes are drawn or downloaded.
38. **Backgrounds (M8.5, the screens; the built-in entries come from the guides themselves):** with Beginner mode on, a guide that carries background entries adds a closed section
    **Background** ("History and sources. Not a reading of your cards.") under the Meaning on a **card page**, on a **deck page**, a **spread page**, the **I Ching** page in
    **Library > Methods**, in the **card panel of the reading wizard** and under a **chart** on the person page. Press Enter or Space on the line to open it: each entry shows its kind,
    how certain it is ("Well documented", "Traditional account", "Disputed", "Origin unknown", always as words with an icon), the guide's own text, its sources (an address is a link),
    "Draft, not yet reviewed" until the owner signs it off, and "From the guide: ...". Nothing is shown for a thing no guide has an entry for, and nothing with the mode off. To try it before the
    built-in entries exist, zip a guide with a `background/en.yaml` (the shape is in `docs/GUIDE-PACKS.md`; `fixtures/packs/valid/guide-background` is a valid one for Lenormand), import it in
    Settings > Packs, choose it under Guides, and open the page its `target` names (its deck `id` must be an installed deck, for example `rws-1909`).
39. **Learn (M8.5, the section shell):** **Learn** is in the sidebar (on a phone: Settings, **More**). It is a sandbox where you move values and watch a chart change; the paragraph on top says
    nothing is saved, that nothing leaves your device except the calculations your own server does, and that it explains how a chart is worked out and never what it means. The sandbox person ("Sample
    person", born in the invented town Sampleton) is fictional. The **Overview** and the three labs are links in the row under it (Tab to a link, Enter): **Western lab** (date, time, zone, place, house system, the ghost chart),
    **紫微 time stack** and **八字 time stack** (the layers 大限 to 流时 and the unit scrubbers). Try **Use a person's chart**: choose someone with a birth recorded (**People & things**); a framed banner names whose data is
    on screen, the lab opens on their birth (the Western lab at the birth instant, set by hand), and anything the record does not know is said in words (no time: planets only, or no 紫微 chart; no gender: no 紫微 or 八字
    chart). The address stays free of the birth (look at the fragment while you move a slider), **Hide the name** replaces the name in the banner and the tab title, and **Back to the sandbox person** (or leaving the section, or a
    reload) forgets it; nothing is saved to the record. Switch Beginner mode on: the labs' own words (the ghost, interpolated and exact numbers, following the clock, the layers) get an (i); with the mode off none is drawn. Stop
    the server (or go offline) and move to a date far away: "This section needs your server" appears and the last chart stays readable. Look at it at 390 px and in 简体中文.

40. **Rule packs and regrouping (ADR-0162; guide in `docs/RULES-PACKS.md`):** zip the folder `fixtures/packs/valid/rules-example`
    (`cd fixtures/packs/valid/rules-example && zip -r ../../../../rules-example.zip .`, files at the archive root) and import it as an administrator in Settings, **Packs**
    ("Check and install"). There is nothing to choose afterwards, and every account sees its labels; the app has no way to remove it again, so use a throwaway data folder
    if that matters. Enter an I Ching reading with the cast `7 8 9 8 7 7` (bottom line first), tag it `career` and give it an open prediction (in an accepted interpretation).
    Its reading page shows the matched-rule badge "Career, nuclear 未济, line 3 moving"; take the tag away and the badge goes. Then try `7 7 8 7 7 6` with the question
    category `career`: the page shows the regrouped hexagrams 28, 61, 43, 10, 9, 44 and the badge "Example rule four". Try `7 8 9 8 9 7` (lines 3 and 5 change, one in
    each half): no hexagrams are shown until you say which half; choose one, reload, and it asks again. A cast with no changing line has no such block. Badges appear on
    the reading page only, and nothing about a match is stored or appears in a copy, an export or MCP.

Also worth a look at 390 px width (browser dev tools device mode), in dark mode, and with the keyboard
only (`?` opens the shortcut sheet; Ctrl/Cmd+Enter saves from a text field).

### Move one entry to another instance or account

Moves ONE entry from People and things, with the readings it is in and their photos, to another Seshatlas or to another account on
the same one. You need two places: two servers, or two accounts (an invitation, see the multi-user part of `docs/DEPLOY.md`).
Importing a file into the account it came from is a fair first try: the entries you brought along merge into themselves, the readings
are "already here", and each placeholder is created as a new entry, so you see what a stand-in looks like.

1. **Export.** Open the entry and press **Export for another instance**. The older download on the same page is the subject-access
   file, a different thing, and it cannot be imported. The dialog lists the entries connected to this one: the ones it links to,
   and everyone in the readings that will travel. For each, choose **Bring along** (the whole entry goes: aliases, summary, birth
   data, stories, links, consent history, and the record of a client) or **Replace with a placeholder** (the default). A
   placeholder holds only the kind of entry and a name you type; the box starts as the entry's pseudonym, so nothing real leaves
   unless you type it. **Include readings and photos** is on; switch it off to send the entry alone. Client sessions never go in
   the file (the dialog counts them), nor do earlier revisions, the trash or export records. **Make the file** saves
   `seshatlas-transfer-<id>.zip`. It is not encrypted: keep it as private as the diary and delete it once it is imported.
2. **What a placeholder means, and what it does not.** It replaces the names and aliases the app knows, in every text that
   travels. It is **not anonymisation**. A different spelling, a nickname that is not saved as an alias, a name written inside a
   photo, or a detail that points to someone can still be in the file, and a name that two entries share is left alone. After the
   download the dialog says how many places may still show a name (the server also sends the count in the header
   `x-seshatlas-scrub-skipped`). Look through the file before you send it.
3. **Import.** On the other side open People and things and press **Import**, then choose the zip. A **check** (a dry run) starts at
   once and writes nothing. There is one card for each entry in the file, with what would happen to it: **Create** when it is new
   here; **Merge into** itself, keeping your values, when it is already one of yours; a new entry under a new id, without a word
   about why, when the id belongs to someone else. Under "Entries of yours with the same name or alias", **Merge into this** joins
   it to one of yours. A merge shows where the values differ (**Mine** and **In the file**) and asks **Keep mine** or **Take
   theirs**. Taking theirs replaces your values and cannot be undone except by editing them back. Whatever is only on one side is
   added either way. Change a choice and **Import** waits until you press **Check again**. The totals say how many readings and
   photos would come in and how many are already here. **Import** writes everything or nothing, and the finished screen links to
   the entry.
4. **What the warnings mean.**
   - *A stand-in that the exporting side named:* a placeholder. If the real entry is already here, choose **Merge into** and pick it.
     The placeholder then adds no name and no alias to it.
   - *Must settle:* the import is held back. The usual one is a name that is the pseudonym of another of your entries: type another name.
     Others: the entry you chose is in the trash, is another kind of entry, or no longer exists.
   - *Consent starts as "not recorded":* a grant is not carried over (record it again); a refusal to share with a model is kept. The
     consent history comes along.
   - *Pending interpretations:* text an assistant wrote arrives pending whatever the file said. Accept it again.
   - *Client:* a client arrives as a client only while Professional is on here, and its contact details only when this server's
     `SESHATLAS_FIELD_KEY` can open them. Otherwise the entry is ordinary or the contact is left out, and the check says so.
   - *Photos:* each photo is re-encoded like an upload, so it is a little smaller and loses its metadata; one that cannot be read is
     left out and counted.
   - *Left out or dropped:* links, mentions, readings whose querent or reader you skipped, and aliases past the 50 an entry may hold.
   - *Another import is running on this server:* only one runs at a time, for everyone. Try again in a minute.
5. **The same-file warning.** If this account already imported this very file, the check says when, and **Import** stays held back
   until you tick "Import this file again anyway". It recognises the same bytes. A new export of the same entry is a different file
   (the time is inside it), so it is not caught: what protects you then is that readings already here are not imported twice and
   entries merge into themselves.

## 3. Connect an LLM client (M4, M4.1)

A connected program can read what you let it and **propose** interpretations; it cannot draw, change or accept anything.
What it proposes waits in **Pending** until you accept it. **MCP is off until you switch it on.** Start with a local client,
which needs no public address.

1. In the app open **Settings → Connected apps** and switch **Let apps connect** on. A dialog says what that opens (the MCP address
   and the sign-in addresses) and, if there is no public https address, that apps in the cloud cannot reach you. Nothing is shared
   by turning it on. Switch it off again any time: your apps and tokens are kept but nobody can use them.
2. Build the bridge once: `corepack pnpm --filter @seshatlas/mcp build`.
3. Choose **Create a local token**. A new token starts with **only the server's default permissions** (calendar and sky facts);
   "More permissions" folds out the rest, each with its risk (low, medium, high). Tick only what the program needs, then
   **Create token**. The token is shown **once**; the dialog also has a ready-to-paste snippet for **Claude Desktop**
   (`claude_desktop_config.json`) and **Claude Code** (`claude mcp add ...`). Replace `/absolute/path/to/seshatlas` with this folder.
4. Restart the client and ask it to list your decks or "add an interpretation for reading ...". Calls beyond the token's
   permissions are refused. That leaves a **permission request**: a quiet mark beside Pending in the navigation (top bar on a phone)
   and a note on Home. Nothing opens by itself. Open **Pending → Permission requests**, read what the app tried and what it
   needs, then **Allow** (tick fewer, or give more), **Deny**, or **Deny and don't ask again for 24 hours**. If a powerful (high-risk)
   permission is ticked, Allow asks a second time, naming the app and what that permission reaches ("Go back" or Escape cancels).
   After Allow the same
   token works on its next call. Take it back any time in **Settings → Permissions**, which also lists every permission of every
   app with its last use, and, at the bottom, "Things no app may ever do" (mostly a joke; the card entry wears a "Not a joke. Really." badge).
5. A proposed interpretation appears under **Pending → Proposed text**. Open it: you see who wrote it, any invented-card or
   stale-reading warning, and the predictions that accepting would create. **Accept as it is** or **Edit, then accept** both ask you
   to confirm first; **Reject** asks too. Only after accepting does it show on the reading (labelled "via <app>"), in search,
   exports, statistics and Open loops.
6. **Connected apps** lists each app with what it may do, last use and calls; **Edit** changes permissions, how people appear
   (pseudonyms, removed, or real names with a warning) and the rate limit; **Revoke** stops it at once. **Settings → Audit log**
   (also "Activity" on an app) shows every call and decision, without any content. An entity page's "What has left the system"
   lists what a tool call sent to which app.

For an app that connects through OAuth (to see the consent screen yourself in development: the MCP Inspector, or
`claude mcp add --transport http seshatlas http://127.0.0.1:8731/mcp` and then `/mcp` in a Claude Code session) your browser opens
`/oauth/consent`. An app that names no permissions starts with only the minimal set; the screen shows it, and under "Also give it"
you can tick more. If it asks for a powerful (high-risk) permission, that box starts **unticked** (the same in the permission
dialog of step 4): tick it only if you mean to, and Approve then asks a second time. The screen also says when the app registered and from which rough network
(a hint, not proof), and a loopback callback works on any port. Hosted connectors (claude.ai, ChatGPT, the Gemini app) need an https address (`SESHATLAS_PUBLIC_URL`); until
there is one, Connected apps says so and local tokens keep working. Details and what was and was not verified against real
clients: `docs/MCP-CLIENTS.md`.

Two quiet settings worth a look: **Settings → Backups** says whether new backups are encrypted (a check mark, or one plain line
and how to fix it), and **What redaction keeps** has a switch that also hides names of people who are not part of a reading when
you copy a pseudonymized or stripped export (on by default; apps always have that protection).

## 4. Files, backup and verification

Run these from the repo root and keep the absolute `$PWD/...` paths: `pnpm --filter` runs inside the
package folder, so relative paths would point to the wrong place.

```sh
# stop the server first, then: plain-file mirror (Markdown + YAML)
corepack pnpm --filter @seshatlas/cli seshatctl export mirror ~/seshatlas-mirror --data-dir $PWD/.data
# snapshot + attachments + packs as a tarball
corepack pnpm --filter @seshatlas/cli seshatctl backup ~/seshatlas-backups --data-dir $PWD/.data
# validate a pack folder or zip
corepack pnpm --filter @seshatlas/cli seshatctl pack validate $PWD/packages/packs/decks/rws-1909
```

**Encrypted backups (optional).** The server needs only your PUBLIC age key; the private key stays with you.
Make a pair with the `age-keygen` tool, or without installing anything (from the repo root):

```sh
# the file it writes has "# public key: age1..." and a line starting AGE-SECRET-KEY-: keep that file OFF the server
(cd apps/server && node -e "import('age-encryption').then(async a => { const i = await a.generateIdentity(); console.log('# public key: ' + await a.identityToRecipient(i)); console.log(i) })") > ~/seshatlas-key.txt
chmod 600 ~/seshatlas-key.txt
# start the server (or run seshatctl) with the public key; every backup is then <name>.tar.gz.age
SESHATLAS_BACKUP_AGE_RECIPIENT=age1... corepack pnpm --filter @seshatlas/cli seshatctl backup ~/seshatlas-backups --data-dir $PWD/.data
# without the key the file is unreadable; with it you get the tarball back (extract into an empty data folder)
corepack pnpm --filter @seshatlas/cli seshatctl backup decrypt ~/seshatlas-backups/seshatlas-backup-<stamp>.tar.gz.age --identity ~/seshatlas-key.txt
```

A wrong key says so and leaves no file; a bad `SESHATLAS_BACKUP_AGE_RECIPIENT` (for example the private key by
mistake) stops the command or the server at start. More in `apps/server/README.md` (Backups).

To prove the mirror rebuilds everything: stop the server, point `--data-dir` at a new empty folder,
`seshatctl import mirror ~/seshatlas-mirror --data-dir <new>`, start the server on it, run setup to set a
passphrase, and compare a reading and its export.

One exception: a deck with `share_pack: false` and a diagram pack that is `share_pack: false` or has a personal-use credit are left out of the mirror (a `NOT-SHARED.yaml` stub with the credits sits in their folder). `import mirror` names them and installs nothing for them; restore them from a backup.

The mirror and the backup move a whole journal. To move ONE entry, with its readings and photos, use **Export for another instance** (see "Move one entry to another instance or account" in section 2).

```sh
corepack pnpm check   # schemas, P1 guard, lint, typecheck, ~4,400 unit and integration tests
corepack pnpm e2e     # ~220 browser tests (Chromium), about 6 minutes; builds the app first
E2E_WEBKIT=1 corepack pnpm e2e --project=webkit   # the same in Safari's engine (most specs)
```

## 5. What is not built

Hosted MCP connectors checked against real services (see `docs/MCP-CLIENTS.md`), professional/client sessions and reports (M9),
offline writes and multi-user (M10). The western chart (M6.1) shows aspect patterns only when you switch them on (item 31f; no fixed stars yet), and has no composite/synastry charts and no hourly transits; Chiron and the asteroids cover the years
1800 to 2399 (the bundled Swiss data files; more years go in the data folder); the sidereal zodiac and houses need the Swiss Ephemeris (the official image has it). Not yet checked on a real phone, a Linux host, or any real hosted LLM client.
Checked with Docker (OrbStack) on 2026-11-04: `deploy/Caddyfile` passes `caddy validate`, the image builds and runs as a
non-root user with a read-only filesystem, and `/healthz` answers; MCP and the OAuth addresses answer 404 until you switch
MCP on. Not run: the whole Caddy-plus-app stack with a real public domain and certificate.

## 6. Where to read more

`docs/IMPLEMENTATION.md` (decisions), `docs/security-review.md` (what was attacked and fixed),
`docs/adr/` (every deviation from the spec), `docs/handoffs/` (per-area notes and open findings),
`docs/handoffs/e2e-findings.md`.
