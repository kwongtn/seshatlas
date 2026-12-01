// Beginner mode (ADR-0078): the words of the (i) popover and the explanations of the app's own terms (tier U).
// Loaded only while Beginner mode is on (`loadArea('help')`, from the first <Hint>). These texts say what a word in the
// APP means. They never say what a card, chart or reading means (P2); a tradition's terms come from guide packs (M8.1).
// A term is `help.app.<id>.term`, `.short` (plain text, 200 characters at most) and optionally `.body` (Markdown subset:
// paragraphs, emphasis, strong, lists, quotes, http(s) links).
export default {
  'help.open': 'About {term}',
  'help.close': 'Close',
  'help.more': 'More',
  'help.less': 'Less',
  'help.moreOf': 'More about {term}',
  'help.from': 'From {from}.',
  'help.from.app': 'the app',
  'help.footer': 'Explains a term, not a reading of your cards.',
  'help.footer.chart': 'Explains a term, not a reading of your chart.',

  // The pack author's own words about a spread or a deck, shown in Beginner mode where the screen has not shown them yet (ADR-0084).
  // They are the author's text, never the app's (P2), and the pack is named.
  'help.pack.spread': 'About this spread',
  'help.pack.deck': 'About this deck',
  'help.pack.from': 'From the pack: {name}',
  'help.pack.written': 'Written by the pack’s author and shown as written, not by Seshatlas.',

  // The symbols of a chart picture (ADR-0083): one button under the picture opens the list of the terms it uses. Group names say what
  // KIND of thing a term is. They never say what a placement means (P2).
  'help.chart.legend': 'What do these symbols mean?',
  'help.chart.group.planet': 'Planets and luminaries',
  'help.chart.group.point': 'Calculated points',
  'help.chart.group.asteroid': 'Minor bodies',
  'help.chart.group.angle': 'Angles',
  'help.chart.group.sign': 'Signs',
  'help.chart.group.aspect': 'Aspects',
  'help.chart.group.house-system': 'House system',
  'help.chart.group.motion': 'Motion',
  'help.chart.group.ziwei-palace': 'Palaces',
  'help.chart.group.ziwei-star': 'Stars',
  'help.chart.group.ziwei-hua': 'The four transformations (四化)',
  'help.chart.group.bazi-pillar': 'Pillars',
  'help.chart.group.bazi-stem': 'Heavenly stems',
  'help.chart.group.bazi-branch': 'Earthly branches',
  'help.chart.group.bazi-ten-god': 'Ten gods',
  'help.chart.group.bazi-element': 'Elements',
  'help.chart.group.bazi-nayin': 'Na Yin',
  'help.chart.group.bazi-stage': 'Twelve stages',
  'help.chart.group.bazi-concept': 'Row heads and captions',
  'help.chart.group.bazi-solar-term': 'Solar terms',
  'help.chart.group.meso': 'Mesoamerican calendars',
  'help.chart.group.fengshui': 'Feng Shui',
  'help.chart.group.vedic': 'Vedic astrology',
  'help.chart.group.numerology': 'Numerology',
  'help.chart.group.hebrew': 'Hebrew calendar',
  'help.chart.group.kp': 'KP (Krishnamurti Paddhati)',
  'help.chart.group.element': 'Elements',
  'help.chart.group.modality': 'Modalities',
  'help.chart.group.human-design': 'Human Design',

  'help.app.bundle.term': 'Bundle',
  'help.app.bundle.short':
    'The text Seshatlas puts together from a reading, so that you can paste it into an AI assistant yourself.',
  'help.app.bundle.body':
    'A bundle holds the question, the cards in their positions, your notes and any extra context you ticked. You can read it before it goes anywhere.\n\nNothing is sent for you. You copy it or save it as a file, and **each export is recorded** under the reading.',

  'help.app.pending.term': 'Pending',
  'help.app.pending.short':
    'Text that an app proposed and that waits for your decision. It does not count anywhere until you accept it.',
  'help.app.pending.body':
    'While it is pending, the text stays out of your readings’ record, search, bundles and statistics. Accepting it asks you to confirm.',

  'help.app.orientation.term': 'Orientation',
  'help.app.orientation.short':
    'How a card lay when you drew it, kept as a turn in degrees. The deck decides which turns get a name, such as upright.',
  'help.app.orientation.body':
    'Seshatlas records the turn as you set it. 0° is the card standing upright, and the angle grows clockwise.\n\nSome decks only tell upright from reversed, some have no orientation at all. Others divide the circle into **bands**: each is a range of degrees with its own name, drawn as an arc on the dial. With **Snap to band centres** on, the card jumps to the middle of a band instead of an exact angle. You can also type the degrees.\n\nThe name is worked out from the degrees, so the degrees stay the record.',

  'help.app.method.term': 'Method',
  'help.app.method.short':
    'The kind of reading you record, such as tarot, Lenormand, playing cards, runes or I Ching. Each has its own way of entering cards or a cast.',
  'help.app.method.body':
    'Each method comes from a **method pack** that tells Seshatlas how that kind of reading is entered and shown. The pack names an *adapter*, the part of the app that handles it.\n\nSeveral packs can exist for one method. New readings use the one you choose in Settings, Packs; readings you already saved keep the pack they were saved with.',

  'help.app.revision.term': 'Revision',
  'help.app.revision.short':
    'A numbered earlier version of a reading’s record. One is kept when you change its time, place, question, deck, spread, cards or cast.',
  'help.app.revision.body':
    'Notes, tags and photos can change without making a revision. The History section of a reading lists them, with the reason you gave if you gave one.\n\nAn interpretation remembers the revision it answered, so you can see when it was written about an earlier version of the draw.',

  'help.app.interpretation.term': 'Interpretation',
  'help.app.interpretation.short':
    'Text that answers a reading: one you wrote, a reply you pasted from an AI assistant, or one an app proposed. Each keeps its author.',
  'help.app.interpretation.body':
    'A reading can hold several, and you can compare them side by side. Replies from a model stay as pasted; only the ones you wrote yourself can be edited.\n\nText an app proposes is **pending** until you accept it.',

  'help.app.calendar-context.term': 'Calendar and sky',
  'help.app.calendar-context.short':
    'Facts worked out from the time of a reading, such as the Chinese calendar date and the Moon’s phase. They are calculations, not interpretations.',
  'help.app.calendar-context.body':
    'They are saved with the reading, and Recompute works them out again. Which providers run is chosen by whoever runs the server, not in Settings.',

  'help.app.meaning-layers.term': 'Where a meaning comes from',
  'help.app.meaning-layers.short':
    'A card’s meaning is built from layers: the deck’s own text, any overlay pack, and your own notes. Each part says which layer it came from.',
  'help.app.meaning-layers.body':
    'Later layers sit over earlier ones: the deck first, then **overlay packs** (meanings someone else wrote to lay over a deck), then **your own meaning**, which you can write on this page.\n\nNothing you write changes the deck. Remove it and the deck’s text is back.',

  'help.app.pack.term': 'Pack',
  'help.app.pack.short':
    'A bundle of files that adds content to the app: a deck, a spread, meanings, prompts or a method. Several come built in.',
  'help.app.pack.body':
    'A pack is a folder or .zip of YAML files and images. Seshatlas checks all of it before it installs anything. You add your own in Settings, Packs.\n\n- **Deck**: the cards.\n- **Spread**: the positions and their layout.\n- **Meaning overlay**: meanings laid over a deck.\n- **Prompts**: blocks of instruction for the text you give a model.\n- **Method**: the data for one kind of reading.',

  'help.app.licence.term': 'Licence',
  'help.app.licence.short':
    'The terms the pack’s author gives for using its files, written as a short SPDX code such as MIT or CC0-1.0. Seshatlas shows what the pack declares.',

  'help.app.position-stack.term': 'Can stack',
  'help.app.position-stack.short':
    'Whether more than one card may be laid in the same position of the spread.',

  'help.app.stats-pool.term': 'Pool',
  'help.app.stats-pool.short':
    'The cards counted together. Cards of the same method and the same deck size share a pool, so two decks with matching card names count as one.',
  'help.app.stats-pool.body':
    'Each pool has its own expected count, because the chance of one card depends on how many cards the deck holds. A pool of 78 cards and a pool of 36 cards are never mixed.\n\nDecks whose cards share standard names, such as two tarot decks, count together. Other decks are counted deck by deck.',

  'help.app.stats-expected.term': 'Expected count',
  'help.app.stats-expected.short':
    'How many times each card would appear if every card in the pool were equally likely: the cards counted, divided by the cards in the deck.',
  'help.app.stats-expected.body':
    'It is a yardstick for the counts beside it, not a statement about any future draw.',

  'help.app.stats-ratio.term': 'Ratio to expected',
  'help.app.stats-ratio.short':
    'The times a card appeared divided by its expected count. 1 means as often as an even spread would give; 2 means twice as often.',

  'help.app.stats-p-value.term': 'p-value',
  'help.app.stats-p-value.short':
    'How unusual a count is if every card were equally likely, from an exact two-sided binomial test. The smaller it is, the more unusual the count.',
  'help.app.stats-p-value.body':
    'Every card of the pool is tested, so about 1 in 20 cards pass by chance alone (p below 0.05).\n\nThe recurring-cards rule here also asks for at least 2 appearances and twice the expected count. It is a rule of thumb about your records, and says nothing about why a card came up.',

  'help.app.stats-n.term': 'Pool size (n)',
  'help.app.stats-n.short':
    'The number of cards counted in this pool: every card laid in the selected readings, a repeated card counted each time.',

  'help.app.reading-roles.term': 'Querent, reader, mentioned',
  'help.app.reading-roles.short':
    'How an entry is tied to a reading. Querent: who the reading is for. Reader: who did the reading. Mentioned: named with @ in the text.',
  'help.app.reading-roles.body':
    'In the reading form the first two are “Who is it for” and “Read by”. They are set when you record or edit a reading. A mention comes from writing @Name in the question or notes, or from adding the entry as a chip.\n\nOne entry can have several roles in the same reading. Its page lists every reading it appears in.',

  'help.app.tokens.term': 'Tokens',
  'help.app.tokens.short':
    'The unit a language model counts text in, roughly a short word or a few letters. The token budget is the size limit you give a bundle.',
  'help.app.tokens.body':
    'Seshatlas estimates tokens from the length of the text: about one per four Latin letters and about two per three Chinese characters. It is an estimate, not an exact count, and a model may count differently.\n\nWhen a bundle is over the budget, parts are trimmed in this order: related readings, then the stories of people, card text, position meanings and the earlier reply. A note in the bundle says what was trimmed.',

  'help.app.template.term': 'Prompt template',
  'help.app.template.short':
    'The instructions that open a bundle, put together from blocks in an order you choose. Built-in templates never change; you save your own copy.',
  'help.app.template.body':
    'A **block** is one piece of instruction text: a persona, a method, a question, an output format or a guardrail. A template lists blocks in order, and a block may hold placeholders that are filled from the reading when the bundle is made.\n\nSaving makes a new version. Earlier versions stay, and each export names the version it used. Your own templates and blocks live in your own prompt pack, which goes into the mirror.',

  'help.app.trailer.term': 'Trailer',
  'help.app.trailer.short':
    'A small JSON block at the end of an AI reply, marked seshatlas_trailer, that lists its summary, themes and predictions in a form the app can read.',
  'help.app.trailer.body':
    'The built-in output blocks ask the model to end its reply this way. Seshatlas reads the block on this device when you paste, and **the reply itself is saved exactly as pasted**.\n\nWithout a block, or when it cannot be read, the reply is still saved and no predictions are taken from it. You can add predictions by hand later.',

  'help.app.open-loop.term': 'Open loop',
  'help.app.open-loop.short':
    'A prediction still waiting for you to say what happened. It shows here once its check-in date has passed or is within the next seven days.',
  'help.app.open-loop.body':
    'Recording what happened takes it off the list. A prediction with no check-in date never shows here.\n\nThe same check-in dates can appear in your calendar app through the calendar feed.',

  'help.app.ics-feed.term': 'Calendar feed',
  'help.app.ics-feed.short':
    'A private web address that your calendar app can subscribe to. It lists a 30-minute event for each prediction that is waiting for its check-in, and an event for each session with a client.',
  'help.app.ics-feed.body':
    'Each check-in event is titled “Seshatlas check-in” and links to the reading; the prediction’s own text is not in the feed. Each session event is titled “Seshatlas session” and links to the session; it lasts as long as the session you recorded (30 minutes when none), and holds no name, question, fee or summary.\n\nThe address holds a secret: anyone who has it can read the feed. Make a new address if it was shared by mistake. Your calendar app must be able to reach this server to subscribe.',

  'help.app.follow-up.term': 'Follow-up',
  'help.app.follow-up.short':
    'A note you add afterwards about what happened, with your own judgement of the outcome and an optional rating. Only you can write one.',
  'help.app.follow-up.body':
    'It can be about one prediction or about the whole reading. Outcomes are yours to choose: it happened, partly, it did not, or unclear. Statistics and filters count them as you recorded them.',

  'help.app.export-record.term': 'Export record',
  'help.app.export-record.short':
    'A note the app keeps each time a bundle leaves: when, where it went (copied, downloaded or sent to a connected app), the kind of bundle, the redaction and the template used.',
  'help.app.export-record.body':
    'The record is how you can see what left the app, and a pasted-back reply can point to the export it answers. It is kept with the reading.',

  'help.app.prediction.term': 'Prediction',
  'help.app.prediction.short':
    'A statement, with an optional time frame, that you or an AI assistant wrote down so it can be checked later. Seshatlas never makes one.',
  'help.app.prediction.body':
    'It comes from an interpretation you saved, or you add one by hand. Its **check-in date** is the end of its time frame, or 21 days after the reading when there is none (a reply may name its own). On that date it shows in Open loops, and in your calendar feed if you turned that on.\n\nWhen the time comes, you record what happened in your own words. Only you judge how it turned out.',

  'help.app.redaction.term': 'Redaction',
  'help.app.redaction.short':
    'Hides the names of people in a bundle before it leaves the app. Your saved readings are not changed.',
  'help.app.redaction.body':
    'There are three levels:\n\n- **None**: the text as you wrote it.\n- **Pseudonyms for people**: names become stand-ins such as “Person A”. By default emails, phone numbers and places are removed, and birth dates keep only the year and month.\n- **Remove people**: sections about people are left out, and each mention becomes a role word such as “[a colleague]”.\n\nA stricter level from your defaults or from a person’s consent always wins over the one you pick here.',

  'help.app.mcp.term': 'MCP',
  'help.app.mcp.short':
    'Model Context Protocol: a standard way for an AI program to ask a server for information and to send it text. Seshatlas can act as that server for programs you approve.',
  'help.app.mcp.body':
    'It is **off** until you switch it on in Settings, Connected apps. While it is on, a program can ask to connect. It reads nothing until you approve it, and then only what you allow.\n\nPrograms on this computer, such as Claude Desktop or Claude Code, can connect with a **local token**. Apps that run in the cloud, such as claude.ai, ChatGPT or the Gemini app, need your server to have a public https address.',

  'help.app.risk-level.term': 'Risk level',
  'help.app.risk-level.short':
    'How much a permission lets an app see or do: low, medium or high. A high-risk permission is never ticked for you.',
  'help.app.risk-level.body':
    '- **Low**: decks, spreads and card meanings, and calendar and sky facts.\n- **Medium**: your readings, the people you recorded, and statistics.\n- **High**: birth data, stories and gender of people, and proposing text for your pending queue.\n\nYou tick a high-risk permission on purpose, and Seshatlas asks you to confirm before it is given.',

  'help.app.scope.term': 'Permission (scope)',
  'help.app.scope.short':
    'One kind of access an app can ask for, such as reading your accepted interpretations. You decide which to grant.',
  'help.app.scope.body':
    'The screens call a scope a **permission**. An app that connects starts with a small set that holds nothing personal. When it needs more, it asks, and you grant or deny each one.\n\nThe most sensitive ones are never ticked for you.',

  'help.app.redirect-address.term': 'Redirect address',
  'help.app.redirect-address.short':
    'The address your browser is sent back to after you answer a connection request. The app gave it when it registered.',
  'help.app.redirect-address.body':
    'Seshatlas sends you only to the address the app registered. If the server answers with a different one, this page stays where it is.\n\nFor an address on your own computer, any port is accepted unless the operator turned that off; the rest of the address must match exactly.',

  'help.app.age-encryption.term': 'Age encryption',
  'help.app.age-encryption.short':
    'A small, standard way to lock files with a pair of keys. New backups are locked with your public key; only your private key can open them.',
  'help.app.age-encryption.body':
    'The server holds only the **public** key, which starts with age1 and is set by whoever runs the server (SESHATLAS_BACKUP_AGE_RECIPIENT). The private key stays with you, so a stolen disk or backup folder cannot be read.\n\nKeep the private key safe: without it an encrypted backup cannot be opened. You open one with the seshatctl command line tool or the standard age tool.',

  'help.app.mirror.term': 'Plain-file mirror',
  'help.app.mirror.short':
    'A copy of your diary as ordinary Markdown and YAML files in the data folder, written on request and by the nightly job. You can read it without Seshatlas.',
  'help.app.mirror.body':
    'It can rebuild the database, but it is not a backup archive: backups are separate files, can be encrypted, and do not contain the mirror.\n\nThe mirror files are plain text, so anyone who can open the data folder can read them.',

  'help.app.search-words.term': 'How search matches',
  'help.app.search-words.short':
    'Every word you type has to appear in the reading, in any order. Part of a word is enough, and there is no special syntax.',
  'help.app.search-words.body':
    'Words are split at spaces, and the first 16 are used. Quote marks, OR, * and similar are searched as typed, not as operators.\n\nSearch looks at questions, notes, tags, card names, the interpretations you kept and the people and things named in a reading. Interpretations still waiting for you are not searched.',

  'help.app.tags.term': 'Tags',
  'help.app.tags.short':
    'Short labels you put on a reading so you can find it again. Type one and press Enter or a comma.',
  'help.app.tags.body':
    'Tags are lowercase, and spaces become dashes, so “Work trip” is saved as work-trip. Search finds tags, the timeline can filter by them, and statistics count readings per tag.',

  'help.app.saved-filter.term': 'Saved filter',
  'help.app.saved-filter.short':
    'A set of timeline filters you saved under a name. It appears above the timeline, and choosing it applies the same filters again.',
  'help.app.saved-filter.body':
    'Save one with “Save filter” while filters are on. Remove it with its close button here, or in Settings, Saved filters. Removing a saved filter does not touch any reading.',

  // The learners' section (M8.5 L8a, ADR-0099): words of the labs, defined as words of the app. They say what a lab word is, never what a
  // placement, a layer or a relation means (P2). The Chinese layer names are glossed word for word.
  'help.app.learn-sandbox.term': 'Sandbox',
  'help.app.learn-sandbox.short':
    'A place to move values and watch a chart change. The sample person is invented, nothing here is saved, and the numbers come from your own server.',
  'help.app.learn-sandbox.body':
    'The **sandbox person** and the place called Sampleton are invented. Nobody real is behind them.\n\nTyped values are sent only to your own server, to be calculated. They are not stored, not exported and not part of your record.\n\nThe labs show how a chart is worked out. They never say what a placement or a layer means.',

  'help.app.learn-live.term': 'Following the clock',
  'help.app.learn-live.short':
    'While a lab follows the clock, its scene time moves with the real time on this device. Taking hold of any control stops that, and Follow now brings it back.',
  'help.app.learn-live.body':
    '“Now” is read from this device’s clock and time zone. A wrong device clock gives a wrong now.\n\nA live scene does not ask the server for every tick. It reads the numbers it already holds and asks for more only when it nears the end of them.\n\nA link to a live scene opens live at the moment it is opened. Freeze this moment fixes the scene to the instant it shows.',

  'help.app.learn-ghost.term': 'Ghost chart',
  'help.app.learn-ghost.short':
    'The chart as it was when you committed it, drawn faintly under the live one, with a short line from each old position to its new one.',
  'help.app.learn-ghost.body':
    'The first chart drawn is committed for you. “Commit this chart as the ghost” makes the chart on screen the new ghost.\n\nIn the positions table a column gives how far each body has moved since the ghost, in degrees, minutes and seconds. It is a comparison of two charts from the same calculation.',

  'help.app.learn-settle.term': 'Interpolated and exact numbers',
  'help.app.learn-settle.short':
    'While a control moves, the numbers are read between points the server calculated. A quarter of a second after it stops, the server’s own exact numbers replace them.',
  'help.app.learn-settle.body':
    'The server calculates the sky at fixed steps and the browser reads between them, so the chart can move smoothly. Against the server’s own numbers the difference is under a thousandth of a degree for bodies and under two thousandths for the angles and house cusps.\n\nThe tag above the tables says which kind is shown.',

  'help.app.learn-what-if-offset.term': 'What-if UTC offset',
  'help.app.learn-what-if-offset.short':
    'A teaching mode that replaces the time zone with a fixed offset from UTC, so you can see how the same clock reading becomes a different moment.',
  'help.app.learn-what-if-offset.body':
    'A real time zone has a history: its offset has changed over the years and may change with daylight saving. The what-if offset is one fixed number of hours from UTC, with no history. It is not a place.',

  'help.app.learn-ziwei-layers.term': 'Layers (大限 to 流时)',
  'help.app.learn-ziwei-layers.short':
    'Each layer is a period counted from the birth chart: 大限 (decade limit), 小限 (small limit, by age), 流年 (flowing year), 流月 (flowing month), 流日 (flowing day), 流时 (flowing double-hour).',
  'help.app.learn-ziwei-layers.body':
    'Choosing a layer re-labels the twelve palaces from that layer’s own starting palace and shows its four 四化. The names are word-for-word glosses: 流 is flowing, 限 is limit.\n\nThe month, day and double-hour units are lists the server writes, so a leap month or a 节 month needs no calendar arithmetic here.\n\nThe lab shows which palace and which star each step lands on. It does not say what they mean.',

  'help.app.learn-bazi-layers.term': 'Layers (大运 to 流时)',
  'help.app.learn-bazi-layers.short':
    '大运 (decade luck cycle), 小运 (by age), 流年 (flowing year), 流月 (flowing month), 流日 (flowing day) and 流时 (flowing double-hour) each add a pillar under the four natal pillars.',
  'help.app.learn-bazi-layers.body':
    'Each layer’s pillar is a stem and a branch taken from the calendar for that period. Its 十神 names how its stem relates to the day master. A 节 month is not 30 days and the year turns at 立春; the server’s lists carry the exact edges.\n\nThe lab shows the pillars and their names. It does not say what they mean.',

  'help.app.learn-extension-layers.term': '流分 and 流秒',
  'help.app.learn-extension-layers.short':
    'Finer layers made by analogy: a double-hour split into 12 slices of 10 minutes (流分), and each of those into 12 of 50 seconds (流秒). Not in common use, and with no classical source.',
  'help.app.learn-extension-layers.body':
    'They repeat the rule that makes the 流时: a parent period is split into twelve children, one per palace, counted from the parent’s palace. They are off by default.\n\nThe rule uses the clock only: no sunrise and no latitude. 流秒 is finer than any birth time is recorded. This shows how the layering rule repeats; it is not a claim that the layers are valid or invalid.',

  // Reverse engineer (MRE, U0a): the terms of its shared pieces. They name what the app computes, never what a time means.
  'help.app.rectify-rectification.term': 'Birth-time rectification',
  'help.app.rectify-rectification.short':
    'Narrowing a doubtful or unknown birth time from facts you can give, such as documents, dates and what you remember. The result is a list of time windows.',
  'help.app.rectify-window.term': 'Time window',
  'help.app.rectify-window.short':
    'A stretch of time, with a start and an end, in which every fact you gave can hold at once. It is a range, not one minute.',
  'help.app.rectify-feasible.term': 'Feasible time',
  'help.app.rectify-feasible.short':
    'The total length of time that still fits all your answers. Each answer can shrink it. A wrong answer can remove the true time.',
  'help.app.rectify-civil-time.term': 'Civil-time rule',
  'help.app.rectify-civil-time.short':
    'The rule that turns a clock reading into a moment: the time zone, daylight saving and, before standard time, local mean time. Past rules differ by place and year.',
};
