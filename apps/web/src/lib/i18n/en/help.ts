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

  'help.app.bundle.term': 'Bundle',
  'help.app.bundle.short':
    'The text Seshatlas puts together from a reading, so that you can paste it into an AI assistant yourself.',
  'help.app.bundle.body':
    'A bundle holds the question, the cards in their positions, your notes and any extra context you ticked. You can read it before it goes anywhere.\n\nNothing is sent for you. You copy it or save it as a file, and **each export is recorded** under the reading.',

  'help.app.redaction.term': 'Redaction',
  'help.app.redaction.short':
    'Hides the names of people in a bundle before it leaves the app. Your saved readings are not changed.',
  'help.app.redaction.body':
    'There are three levels:\n\n- **None**: the text as you wrote it.\n- **Pseudonyms for people**: names are replaced by stand-ins.\n- **Remove people**: their details are left out.\n\nA stricter level from your defaults or from a person’s consent always wins over the one you pick here.',

  'help.app.scope.term': 'Scope',
  'help.app.scope.short':
    'One kind of access an app can ask for, such as reading your accepted interpretations. You decide which to grant.',
  'help.app.scope.body':
    'An app that connects starts with a small set of scopes that hold nothing personal. When it needs more, it asks, and you grant or deny each one.\n\nThe most sensitive scopes are never ticked for you.',

  'help.app.pending.term': 'Pending',
  'help.app.pending.short':
    'Text that an app proposed and that waits for your decision. It does not count anywhere until you accept it.',
  'help.app.pending.body':
    'While it is pending, the text stays out of your readings’ record, search, bundles and statistics. Accepting it asks you to confirm.',

  'help.app.export-record.term': 'Export record',
  'help.app.export-record.short':
    'A note the app keeps each time you copy or save a bundle: when, where it went and which redaction was used.',
  'help.app.export-record.body':
    'The record is how you can see what left the app, and a pasted-back answer can point to the export it answers. It is kept with the reading.',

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

  'help.app.prediction.term': 'Prediction',
  'help.app.prediction.short':
    'A statement, with an optional time frame, that you or an AI assistant wrote down so it can be checked later. Seshatlas never makes one.',
  'help.app.prediction.body':
    'It comes from an interpretation you saved, or you add one by hand. Its **check-in date** puts it in Open loops, and in your calendar feed if you turned that on.\n\nWhen the time comes, you record what happened in your own words. Only you judge how it turned out.',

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
};
